/**
 * @file The recovery engine: pure, deterministic business rules. Given what we
 * remember and what the customer just said, it decides what to ask, what to
 * propose and when a write is allowed. It performs no I/O and no LLM calls.
 *
 * Connected to: called by the agent graph's "decide" node; its `execute` value
 * is carried out by `TmsActionService`; its replies are rendered by
 * `conversation/templates`.
 */
import { addDays, weekday } from "../../utils/dates.js";
import type { TmsAction } from "../tms/actions.js";
import type { ReasonCode, Slot } from "../tms/types.js";
import type { AddressParts, Understanding } from "../understanding/types.js";
import type { Reply } from "../conversation/templates.js";

export type ConversationStatus = "awaiting_customer" | "resolved" | "handoff" | "closed" | "opted_out";

/** What the conversation remembers between messages. */
export interface Memory {
  status: ConversationStatus;
  /** Action waiting for the customer's "yes". */
  proposal?: TmsAction;
  date?: string;
  slot?: Slot;
  address: AddressParts;
  unclearCount: number;
  /** We asked whether to stop messaging and are waiting for yes or no. */
  askingStop?: boolean;
  /** The customer says they did not order; we have asked once to check. */
  disputed?: boolean;
}

export const initialMemory = (): Memory => ({ status: "awaiting_customer", address: {}, unclearCount: 0 });

export interface DecisionContext {
  reasonCode: ReasonCode;
  today: string;
  city: string;
  /** Changes the brand permits; all of them when omitted. */
  allowedActions?: readonly string[];
  /** Result of the TMS check for a well-formed pincode in this message. */
  pincodeServiceable?: boolean;
}

export interface Decision {
  memory: Memory;
  replies: Reply[];
  execute?: TmsAction;
}

const MAX_UNCLEAR = 2;
const MAX_DAYS_AHEAD = 3;

const allowed = (type: TmsAction["type"], context: DecisionContext): boolean =>
  type === "opt_out" || (context.allowedActions?.includes(type) ?? true);

/** Applies one understood message to the conversation. */
export function decide(previous: Memory, heard: Understanding, context: DecisionContext): Decision {
  const memory: Memory = { ...previous, address: { ...previous.address } };
  const say = (...replies: Reply[]): Decision => ({ memory, replies });
  if (memory.status === "opted_out") return say();

  if (heard.intent !== "unclear") memory.unclearCount = 0;

  // Once an action is done, a stray "yes", "no" or "thanks" must not reopen the
  // questions. A new day, slot or address is still handled below.
  const chatter = ["confirm", "deny", "unclear", "no_need"].includes(heard.intent);

  // The answer to "shall we stop messaging you?". Anything but yes or no moves on.
  if (memory.askingStop) {
    memory.askingStop = false;
    if (heard.intent === "confirm") return optOut(memory);
    if (heard.intent === "deny") return say(askNext(memory, context));
  }
  if (memory.status === "resolved" && !memory.proposal && chatter) return say({ key: "allSet" });

  // The answer to "did someone at home order it?".
  if (memory.disputed) {
    if (heard.intent === "deny") {
      memory.disputed = false;
      memory.proposal = undefined;
      return say({ key: "askWanted" });
    }
    if (heard.intent === "unclear") {
      // "I don't know": do not force a decision.
      memory.disputed = false;
      memory.proposal = undefined;
      memory.status = "handoff";
      return say({ key: "handoff" });
    }
    if (heard.intent !== "not_ordered") memory.disputed = false;
  }

  switch (heard.intent) {
    case "opt_out":
      return optOut(memory);
    case "no_need":
      // It could mean the parcel or our messages, so ask before acting.
      memory.proposal = undefined;
      memory.askingStop = true;
      return say({ key: "askStop" });
    case "abusive":
      memory.status = "closed";
      memory.proposal = undefined;
      return say({ key: "politeClose" });
    case "ask_discount":
      return say({ key: "noPromise" });
    case "off_topic":
      return say({ key: "redirect" });
    case "confirm":
      if (memory.proposal) {
        const action = memory.proposal;
        memory.proposal = undefined;
        // The brand may have changed its rules since we asked.
        if (!allowed(action.type, context)) return say({ key: "notAllowed" });
        return { memory, replies: [], execute: action };
      }
      return say(askNext(memory, context));
    case "deny":
      if (!memory.proposal) return say(askNext(memory, context));
      memory.proposal = undefined;
      memory.date = memory.slot = undefined;
      memory.address = {};
      return say({ key: "whatInstead" });
    case "pay_online":
      return propose(memory, context, { type: "prepaid" }, { key: "confirmPrepaid" });
    case "cancel":
      return propose(memory, context, { type: "rto", reason: "Customer does not want the parcel" }, { key: "confirmRto" });
    case "not_ordered": {
      // Check once; if they insist, return it without arguing (the client's rule).
      const insisting = memory.disputed;
      memory.disputed = true;
      const action: TmsAction = { type: "rto", reason: "Customer says they did not order it" };
      return propose(memory, context, action, { key: insisting ? "confirmRto" : "checkOrdered" });
    }
    case "family_ordered":
      memory.proposal = undefined;
      return say({ key: "askWanted" });
    case "provide_address":
      return handleAddress(memory, heard.address ?? {}, context);
    case "reschedule":
      return handleSchedule(memory, heard, context);
    case "unclear":
      // A landmark alone, sent while we are collecting an address.
      if (heard.address && (memory.address.line1 || memory.address.pincode)) return handleAddress(memory, heard.address, context);
      memory.unclearCount++;
      if (memory.unclearCount > MAX_UNCLEAR) {
        memory.status = "handoff";
        return say({ key: "handoff" });
      }
      return say(memory.proposal ? { key: "yesOrNo" } : askNext(memory, context));
  }
}

/** Stops all messages and records the opt-out in the TMS. */
function optOut(memory: Memory): Decision {
  memory.status = "opted_out";
  memory.proposal = undefined;
  return { memory, replies: [{ key: "optedOut" }], execute: { type: "opt_out" } };
}

/** The question that moves this kind of failure forward. */
function askNext(memory: Memory, context: DecisionContext): Reply {
  if (memory.proposal) return { key: "yesOrNo" };
  if (context.reasonCode === "ADDRESS_ISSUE" && !memory.date && allowed("address", context)) return { key: "askAddress" };
  if (context.reasonCode === "COD_NOT_READY" && !memory.date && !memory.slot && allowed("prepaid", context)) return { key: "askCod" };
  if (memory.date) return { key: "askSlot" };
  return { key: "askDate" };
}

/** Remembers an action and asks the customer to confirm it. */
function propose(memory: Memory, context: DecisionContext, action: TmsAction, question: Reply): Decision {
  if (!allowed(action.type, context)) return { memory, replies: [{ key: "notAllowed" }] };
  memory.proposal = action;
  memory.status = "awaiting_customer";
  return { memory, replies: [question] };
}

/** Enforces the date window and Sunday rule, then proposes a re-attempt. */
function handleSchedule(memory: Memory, heard: Understanding, context: DecisionContext): Decision {
  let requested: string | undefined;
  if (heard.dayOffset !== undefined) requested = addDays(context.today, heard.dayOffset);
  else if (heard.weekday !== undefined) {
    requested = addDays(context.today, (heard.weekday - weekday(context.today) + 7) % 7);
  }

  if (requested) {
    const tooLate = requested > addDays(context.today, MAX_DAYS_AHEAD);
    if (tooLate || weekday(requested) === 0) {
      memory.date = undefined;
      memory.slot = heard.slot ?? memory.slot;
      memory.proposal = undefined;
      return { memory, replies: [{ key: tooLate ? "tooLate" : "noSunday" }] };
    }
    memory.date = requested;
  }
  memory.slot = heard.slot ?? memory.slot;

  if (!memory.date) return { memory, replies: [{ key: "askDate" }] };
  if (!memory.slot) return { memory, replies: [{ key: "askSlot" }] };
  return propose(memory, context, { type: "reattempt", date: memory.date, slot: memory.slot }, {
    key: "confirmSlot",
    date: memory.date,
    slot: memory.slot,
  });
}

/** Collects address parts and proposes the update once it is complete and serviceable. */
function handleAddress(memory: Memory, parts: AddressParts, context: DecisionContext): Decision {
  memory.proposal = undefined;
  const reply = (r: Reply): Decision => ({ memory, replies: [r] });
  memory.address.line1 = parts.line1 ?? memory.address.line1;
  memory.address.landmark = parts.landmark ?? memory.address.landmark;

  if (parts.pincode !== undefined) {
    if (!/^\d{6}$/.test(parts.pincode)) {
      memory.address.pincode = undefined;
      return reply({ key: "badPincode" });
    }
    if (context.pincodeServiceable === false) {
      memory.address.pincode = undefined;
      return reply({ key: "unservedPincode" });
    }
    memory.address.pincode = parts.pincode;
  }

  const { line1, landmark, pincode } = memory.address;
  if (!line1) return reply({ key: "askHouse" });
  if (!pincode) return reply({ key: "askPincode" });
  return propose(memory, context, { type: "address", address: { line1, landmark, city: context.city, pincode } }, {
    key: "confirmAddress",
    address: [line1, landmark, pincode].filter(Boolean).join(", "),
  });
}
