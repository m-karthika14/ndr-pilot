/**
 * @file The LangGraph conversation workflow. One run handles one customer message:
 *
 *   understand -> checkPincode -> decide -> (act) -> respond
 *
 * The checkpointer keeps each conversation's {@link Memory} under its thread id.
 * Per-run dependencies (TMS client, AWB) are passed in the run config, so API
 * keys are never written to a checkpoint.
 * Connected to: uses `Interpreter`, `recovery/engine`, `TmsActionService` and
 * `templates`; invoked by `ConversationService`.
 */
import { Annotation, END, START, StateGraph, type BaseCheckpointSaver, type LangGraphRunnableConfig } from "@langchain/langgraph";
import { decide, initialMemory, type Decision, type Memory } from "../../services/recovery/engine.js";
import { render, type Reply } from "../../services/conversation/templates.js";
import { TmsActionService, type ActionOutcome, type ShipmentGateway } from "../../services/tms/TmsActionService.js";
import type { TmsAction } from "../../services/tms/actions.js";
import type { TmsClient } from "../../services/tms/TmsClient.js";
import type { ReasonCode } from "../../services/tms/types.js";
import { pickLanguage, type BrandConfig } from "../../services/brand/BrandConfig.js";
import { detectLanguage } from "../../services/understanding/language.js";
import type { Interpreter, Language, Understanding } from "../../services/understanding/types.js";

/** Facts about the shipment, fixed for the life of a conversation. */
export interface ShipmentContext {
  awb: string;
  reasonCode: ReasonCode;
  city: string;
  customerName: string;
}

/** Dependencies for one run. */
export interface RunContext {
  conversationId: string;
  shipment: ShipmentContext;
  tms: ShipmentGateway & Pick<TmsClient, "checkPincode">;
  today: string;
  /** The brand's current rules. */
  brand: BrandConfig;
}

/** A write the agent performed, for the timeline. */
export interface PerformedAction {
  action: TmsAction;
  outcome: ActionOutcome["status"];
}

const replace = <T>(initial: () => T) => Annotation<T>({ reducer: (_old, next) => next, default: initial });

const State = Annotation.Root({
  text: replace<string>(() => ""),
  language: replace<Language>(() => "en"),
  memory: replace<Memory>(initialMemory),
  actionCount: replace<number>(() => 0),
  lastQuestion: replace<string>(() => ""),
  heard: replace<Understanding>(() => ({ intent: "unclear" })),
  pincodeServiceable: replace<boolean | null>(() => null),
  decision: replace<Decision | null>(() => null),
  performed: replace<PerformedAction | null>(() => null),
  replies: replace<string[]>(() => []),
});

export type AgentState = typeof State.State;

const context = (config: LangGraphRunnableConfig): RunContext => config.configurable!.run as RunContext;

export function buildNdrGraph(interpreter: Interpreter, checkpointer: BaseCheckpointSaver) {
  /** Classifies the message and updates the reply language. */
  async function understand(state: AgentState, config: LangGraphRunnableConfig) {
    const heard = await interpreter.interpret(state.text, {
      names: [context(config).shipment.customerName],
      lastQuestion: state.lastQuestion,
    });
    return {
      heard,
      language: pickLanguage(context(config).brand, detectLanguage(state.text) ?? state.language),
      performed: null,
      pincodeServiceable: null,
    };
  }

  /** Asks the TMS about a well-formed pincode before the engine uses it. */
  async function checkPincode(state: AgentState, config: LangGraphRunnableConfig) {
    const pincode = state.heard.address?.pincode;
    if (!pincode || !/^\d{6}$/.test(pincode)) return {};
    try {
      return { pincodeServiceable: (await context(config).tms.checkPincode(pincode)).serviceable };
    } catch {
      return {}; // TMS unreachable: the address write itself will still reject an unserved pincode
    }
  }

  /** Applies the business rules. */
  function decideNext(state: AgentState, config: LangGraphRunnableConfig) {
    const run = context(config);
    const decision = decide(state.memory, state.heard, {
      reasonCode: run.shipment.reasonCode,
      city: run.shipment.city,
      today: run.today,
      allowedActions: run.brand.allowedActions,
      pincodeServiceable: state.pincodeServiceable ?? undefined,
    });
    return { decision };
  }

  /** Writes to the TMS and turns the outcome into a status and reply. */
  async function act(state: AgentState, config: LangGraphRunnableConfig) {
    const run = context(config);
    const { memory, execute } = state.decision!;
    const action = execute!;
    const actionCount = state.actionCount + 1;
    const outcome = await new TmsActionService(run.tms).execute(run.shipment.awb, `${run.conversationId}-${actionCount}`, action);

    const succeeded = outcome.status === "applied" || outcome.status === "already_applied";
    let replies: Reply[] = state.decision!.replies;
    const updated: Memory = { ...memory };
    if (action.type !== "opt_out") {
      if (succeeded) {
        updated.status = "resolved";
        replies = [successReply(action, outcome)];
      } else {
        updated.status = "handoff";
        replies = [{ key: outcome.status === "unconfirmed" ? "pending" : "failed" }];
      }
    }
    return {
      actionCount,
      performed: { action, outcome: outcome.status },
      decision: { memory: updated, replies },
    };
  }

  /** Renders replies and stores the new memory. */
  function respond(state: AgentState) {
    const replies = state.decision!.replies.map((reply) => render(reply, state.language));
    return {
      replies,
      memory: state.decision!.memory,
      lastQuestion: replies.at(-1) ?? state.lastQuestion,
    };
  }

  return new StateGraph(State)
    .addNode("understand", understand)
    .addNode("checkPincode", checkPincode)
    .addNode("decideNext", decideNext)
    .addNode("act", act)
    .addNode("respond", respond)
    .addEdge(START, "understand")
    .addEdge("understand", "checkPincode")
    .addEdge("checkPincode", "decideNext")
    .addConditionalEdges("decideNext", (state) => (state.decision?.execute ? "act" : "respond"), ["act", "respond"])
    .addEdge("act", "respond")
    .addEdge("respond", END)
    .compile({ checkpointer });
}

export type NdrGraph = ReturnType<typeof buildNdrGraph>;

/** The confirmation sent after a successful write. */
export function successReply(action: TmsAction, outcome: ActionOutcome): Reply {
  switch (action.type) {
    case "reattempt":
      return { key: "doneReattempt", date: action.date, slot: action.slot };
    case "address":
      return { key: "doneAddress" };
    case "prepaid":
      return { key: "donePrepaid", link: "shipment" in outcome ? (outcome.shipment.payment_link ?? "") : "" };
    case "rto":
      return { key: "doneRto" };
    case "opt_out":
      return { key: "optedOut" };
  }
}
