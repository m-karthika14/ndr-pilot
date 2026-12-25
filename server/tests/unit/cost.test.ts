/** @file Tests the cost per rescue calculation. */
import { describe, expect, it } from "vitest";
import { computeCost } from "../../src/services/ops/cost.js";

describe("computeCost", () => {
  const settings = { usdToInr: 100, hostingInrPerMonth: 300 };
  const usage = [{ model: "openai/gpt-oss-120b", calls: 2, promptTokens: 1_000_000, completionTokens: 1_000_000 }];

  it("adds token cost and the hosting share, then divides by rescues", () => {
    const now = Date.parse("2026-12-03T00:00:00Z");
    const cost = computeCost({ usage, settings, since: "2026-12-01T00:00:00Z", rescued: 4, now });
    expect(cost).toMatchObject({ llmInr: 104, hostingInr: 20, totalInr: 124, perRescueInr: 31, llmCalls: 2 });
  });

  it("has no per-rescue figure before the first rescue", () => {
    expect(computeCost({ usage: [], settings, rescued: 0 }).perRescueInr).toBeNull();
  });
});
