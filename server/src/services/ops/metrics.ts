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
import { todayIst } from "../../utils/dates.js";
import type { Conversation } from "../../repositories/ConversationRepository.js";

const RESCUE_OUTCOMES = new Set(["reattempt", "address", "prepaid"]);

/** Conversations and rescues per value of one field, largest first. */
function breakdown(conversations: Conversation[], key: (c: Conversation) => string) {
  const groups = new Map<string, { key: string; total: number; rescued: number }>();
  for (const c of conversations) {
    const group = groups.get(key(c)) ?? { key: key(c), total: 0, rescued: 0 };
    group.total++;
    if (RESCUE_OUTCOMES.has(c.outcome ?? "")) group.rescued++;
    groups.set(group.key, group);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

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
    byReason: breakdown(conversations, (c) => c.reasonCode),
    byStatus: breakdown(conversations, (c) => c.status),
    byLanguage: breakdown(conversations, (c) => c.language),
    byBrand: breakdown(conversations, (c) => c.brand),
    /** Conversations started per IST day, oldest first. */
    byDay: breakdown(conversations, (c) => todayIst(Date.parse(c.createdAt))).sort((a, b) => a.key.localeCompare(b.key)),
    failedWrites: count((c) => c.timeline.some((e) => e.event.startsWith("tms_") && /rejected|unconfirmed/.test(e.detail ?? ""))),
  };
}
