/**
 * @file Tests for the Rescue Lab: failure modes, dry-run isolation and results.
 *
 * Connected to: `services/lab/RescueLab` and `SimulatedTms`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryBrandRepository } from "../../src/repositories/BrandRepository.js";
import { InMemoryNdrRepository } from "../../src/repositories/InMemoryNdrRepository.js";
import { RescueLab, type LabRequest } from "../../src/services/lab/RescueLab.js";
import type { Failure } from "../../src/services/lab/SimulatedTms.js";
import { fakeNdr } from "../helpers/agentHarness.js";

/** A lab holding one failed delivery; runs the same script once per failure mode. */
async function simulate(failures: Failure[], messages = ["tomorrow evening", "yes"], changes: Partial<LabRequest> = {}) {
  const events = new InMemoryNdrRepository();
  await events.upsertMany([fakeNdr("CUSTOMER_REFUSED")]);
  return new RescueLab(events, new InMemoryBrandRepository()).run({
    awb: "AWB1",
    today: "2026-12-21",
    blockedActions: [],
    pincodeServiceable: true,
    scenarios: failures.map((failure) => ({ messages, failure })),
    ...changes,
  });
}

describe("rescue lab", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("runs the real agent without touching the network", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("the lab must not use the network")));
    const [result] = await simulate(["none"]);
    expect(result!.status).toBe("resolved");
    expect(result!.shipment.nextAttempt).toBe("2026-12-22, evening");
    expect(result!.turns[1]!.steps.map((step) => step.node)).toEqual(["understand", "checkPincode", "decideNext", "act", "respond"]);
  });

  it("copes with a lost response, an outage and a refusal, side by side", async () => {
    const [lost, down, rejected] = await simulate(["response_lost", "tms_down", "rejected"], ["tomorrow evening", "yes", "yes"]);
    expect(lost!.status).toBe("resolved");
    expect(lost!.turns.flatMap((turn) => turn.writes)).toHaveLength(1);
    expect(down!.status).not.toBe("resolved");
    expect(down!.shipment.nextAttempt).toBeNull();
    expect(rejected!.shipment.nextAttempt).toBeNull();
    expect(rejected!.outcome).toBeNull();
  });

  it("applies the what-if date and blocked actions", async () => {
    // 26 December 2026 is a Saturday, so "tomorrow" is a Sunday.
    const [sunday] = await simulate(["none"], ["tomorrow evening"], { today: "2026-12-26" });
    expect(sunday!.turns[0]!.steps.at(-2)!.detail).toContain("noSunday");
    const [blocked] = await simulate(["none"], ["I will pay online", "yes"], { blockedActions: ["prepaid"] });
    expect(blocked!.turns.flatMap((turn) => turn.writes)).toHaveLength(0);
  });
});
