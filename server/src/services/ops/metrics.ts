/**
 * @file Pilot metrics computed from real conversation records.
 *
 * Definitions:
 *  - contacted: we sent at least one message.
 *  - rescued: a re-attempt, address change or prepaid switch was verified in the
 *    TMS. A customer saying "yes" is not enough, and a return is not a rescue.
 *  - rescued %: rescued / contacted.
 *
 * Connected to: used by `routes/opsRoutes`.
 */
import type { Conversation } from "../../repositories/ConversationRepository.js";

const RESCUE_OUTCOMES = new Set(["reattempt", "address", "prepaid"]);

export function computeMetrics(conversations: Conversation[]) {
  const count = (test: (c: Conversation) => boolean) => conversations.filter(test).length;
  const contacted = count((c) => c.messages.some((m) => m.from === "agent"));
  const rescued = count((c) => RESCUE_OUTCOMES.has(c.outcome ?? ""));
  const minutes = conversations
    .filter((c) => c.resolvedAt)
    .map((c) => (Date.parse(c.resolvedAt!) - Date.parse(c.createdAt)) / 60_000)
    .sort((a, b) => a - b);
  const middle = Math.floor(minutes.length / 2);
  const median = !minutes.length ? null : minutes.length % 2 ? minutes[middle]! : (minutes[middle - 1]! + minutes[middle]!) / 2;

  return {
    conversations: conversations.length,
    contacted,
    responded: count((c) => c.messages.some((m) => m.from === "customer")),
    resolved: count((c) => c.status === "resolved"),
    rescued,
    rescuedPercent: contacted ? Math.round((rescued / contacted) * 1000) / 10 : 0,
    medianMinutesToResolve: median === null ? null : Math.round(median * 10) / 10,
    pending: count((c) => c.status === "awaiting_customer"),
    handoffs: count((c) => c.status === "handoff"),
    returns: count((c) => c.outcome === "rto"),
    optOuts: count((c) => c.status === "opted_out"),
    failedWrites: count((c) => c.timeline.some((e) => e.event.startsWith("tms_") && /rejected|unconfirmed/.test(e.detail ?? ""))),
  };
}
