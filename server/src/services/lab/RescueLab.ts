/**
 * @file Rescue Lab: dry-runs a failed delivery with the real agent, so the ops
 * team can see what would happen before anything does.
 *
 * Each scenario gets its own `ConversationService` with throwaway storage, a
 * `SimulatedTms`, a chosen date and chosen brand rules. The lab is given no TMS
 * client, no conversation store and no API key, so it cannot change anything
 * real. Understanding is rules-only: free and the same on every run.
 * Connected to: used by `routes/labRoutes`; reuses `agents/ndrGraph`,
 * `ConversationService` and the in-memory repositories.
 */
import { randomUUID } from "node:crypto";
import { MemorySaver } from "@langchain/langgraph";
import { buildNdrGraph, type AgentState, type NdrGraph } from "../../agents/ndrGraph/graph.js";
import { InMemoryBrandRepository, type BrandRepository } from "../../repositories/BrandRepository.js";
import { InMemoryConversationRepository } from "../../repositories/InMemoryConversationRepository.js";
import type { NdrRepository } from "../../repositories/NdrRepository.js";
import { SecretBox } from "../../utils/crypto.js";
import type { BrandConfig } from "../brand/BrandConfig.js";
import { ConversationService, NotFoundError } from "../conversation/ConversationService.js";
import { describe } from "../understanding/describe.js";
import { HybridInterpreter } from "../understanding/HybridInterpreter.js";
import { SimulatedTms, type Failure, type SimulatedWrite } from "./SimulatedTms.js";

export interface LabRequest {
  awb: string;
  /** The date the simulation pretends it is (IST, YYYY-MM-DD). */
  today: string;
  /** Changes to switch off for this run, on top of the brand's own rules. */
  blockedActions: string[];
  pincodeServiceable: boolean;
  scenarios: { messages: string[]; failure: Failure }[];
}

/** One node of the agent graph as it ran. */
export interface LabStep {
  node: string;
  detail: string;
}

export interface LabLine {
  text: string;
  english?: string;
}

export interface LabTurn {
  customer: LabLine;
  steps: LabStep[];
  replies: LabLine[];
  writes: SimulatedWrite[];
}

export interface LabResult {
  opening: LabLine;
  turns: LabTurn[];
  status: string;
  outcome: string | null;
  shipment: { status: string; paymentMode: string; nextAttempt: string | null; address: string; optedOut: boolean };
}

/** What a node decided, in a few words. */
function explain(node: string, update: Partial<AgentState>): string {
  switch (node) {
    case "understand":
      return describe(update.heard!);
    case "checkPincode":
      return update.pincodeServiceable === undefined ? "No pincode to check"
        : update.pincodeServiceable ? "Pincode is served" : "Pincode is not served";
    case "decideNext": {
      const { execute, replies } = update.decision!;
      return execute ? `Act: ${execute.type}` : `Reply: ${replies.map((reply) => reply.key).join(", ")}`;
    }
    case "act":
      return `${update.performed!.action.type}: ${update.performed!.outcome}`;
    default:
      return "Reply written from a fixed template";
  }
}

/** The real graph, noting each node as it finishes. */
function traced(graph: NdrGraph, steps: LabStep[]): NdrGraph {
  return {
    updateState: graph.updateState.bind(graph),
    getState: graph.getState.bind(graph),
    async invoke(input: Parameters<NdrGraph["invoke"]>[0], config: NonNullable<Parameters<NdrGraph["invoke"]>[1]>) {
      for await (const chunk of await graph.stream(input, { ...config, streamMode: "updates" })) {
        for (const [node, update] of Object.entries(chunk)) {
          steps.push({ node, detail: explain(node, (update ?? {}) as Partial<AgentState>) });
        }
      }
      return (await graph.getState(config)).values;
    },
  } as unknown as NdrGraph;
}

export class RescueLab {
  constructor(
    /** Read-only access to real events and brand rules. */
    private readonly events: Pick<NdrRepository, "findByAwb">,
    private readonly brands: Pick<BrandRepository, "get">,
  ) {}

  async run(request: LabRequest): Promise<LabResult[]> {
    const ndr = await this.events.findByAwb(request.awb);
    if (!ndr) throw new NotFoundError(`No failed delivery for ${request.awb}`);
    const brand = await this.brands.get(ndr.brand);
    const rules: BrandConfig = {
      ...brand,
      allowedActions: brand.allowedActions.filter((action) => !request.blockedActions.includes(action)),
    };
    // 10:00 IST on the chosen day.
    const clock = Date.parse(`${request.today}T04:30:00Z`);

    return Promise.all(request.scenarios.map(async ({ messages, failure }) => {
      const tms = new SimulatedTms(ndr, failure, request.pincodeServiceable);
      const repository = new InMemoryConversationRepository();
      const brands = new InMemoryBrandRepository();
      await brands.save(rules);
      const steps: LabStep[] = [];
      const service = new ConversationService({
        repository,
        brands,
        graph: traced(buildNdrGraph(new HybridInterpreter(), new MemorySaver()), steps),
        tmsFor: () => tms,
        secrets: new SecretBox(randomUUID()),
        now: () => clock,
      });

      const { id } = await service.startFromEvent(ndr, "simulation", "demo");
      const record = async () => (await repository.get(id))!;
      const [first] = (await record()).messages;
      const turns: LabTurn[] = [];

      for (const message of messages) {
        const seen = { messages: (await record()).messages.length, writes: tms.writes.length };
        steps.length = 0;
        await service.receive(id, message);
        const [heard, ...replies] = (await record()).messages.slice(seen.messages);
        turns.push({
          customer: { text: heard!.text, english: heard!.english },
          steps: [...steps],
          replies: replies.map(({ text, english }) => ({ text, english })),
          writes: tms.writes.slice(seen.writes),
        });
      }

      const end = await record();
      const shipment = await tms.getShipment();
      const next = shipment.next_attempt;
      return {
        opening: { text: first!.text, english: first!.english },
        turns,
        status: end.status,
        outcome: end.outcome ?? null,
        shipment: {
          status: shipment.status,
          paymentMode: shipment.payment_mode,
          nextAttempt: next ? `${next.date}, ${next.slot}` : null,
          address: [shipment.address.line1, shipment.address.pincode].filter(Boolean).join(", "),
          optedOut: shipment.opted_out,
        },
      };
    }));
  }
}
