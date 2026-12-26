/**
 * @file Cross-filtering for the dashboard: choosing a brand narrows every chart
 * except the brand chart itself, so the choice can still be changed there.
 *
 * Connected to: used by `routes/opsRoutes`; builds on `metrics`.
 */
import type { Conversation } from "../../repositories/ConversationRepository.js";
import { todayIst } from "../../utils/dates.js";
import { computeMetrics } from "./metrics.js";

export const DIMENSIONS = ["status", "reasonCode", "brand", "language", "day"] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export type Filters = Partial<Record<Dimension, string>>;

const valueOf = (c: Conversation, dimension: Dimension): string =>
  dimension === "day" ? todayIst(Date.parse(c.createdAt)) : c[dimension];

export function explore(conversations: Conversation[], filters: Filters) {
  /** Conversations passing every filter except the one being charted. */
  const without = (skip?: Dimension) =>
    computeMetrics(
      conversations.filter((c) => DIMENSIONS.every((d) => d === skip || !filters[d] || valueOf(c, d) === filters[d])),
    );
  const all = without();

  return {
    total: all.conversations,
    rescued: all.rescued,
    byDay: without("day").byDay,
    byReason: without("reasonCode").byReason,
    byStatus: without("status").byStatus,
    byBrand: without("brand").byBrand,
    byLanguage: without("language").byLanguage,
  };
}
