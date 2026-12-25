/** @file Tests `OutreachService`: one conversation per event, up to the cap. */
import { describe, expect, it } from "vitest";
import { InMemoryNdrRepository } from "../../src/repositories/InMemoryNdrRepository.js";
import { OutreachService } from "../../src/services/conversation/OutreachService.js";
import { buildAgent, FakeTms, fakeNdr } from "../helpers/agentHarness.js";

describe("OutreachService", () => {
  it("contacts each new event once and stops at the cap", async () => {
    const events = new InMemoryNdrRepository();
    await events.upsertMany([1, 2, 3].map((n) => ({ ...fakeNdr("ADDRESS_ISSUE"), ndr_id: `N${n}`, awb: `AWB${n}` })));
    const { service, repository } = buildAgent(new FakeTms(fakeNdr("ADDRESS_ISSUE")));
    const outreach = new OutreachService(events, repository, service, "key", 2);
    expect(await outreach.run()).toBe(2);
    expect(await outreach.run()).toBe(0);
    expect(new Set((await repository.list()).map((c) => c.awb)).size).toBe(2);
  });
});
