/** @file Tests customer chat links and the demo launcher. */
import { describe, expect, it } from "vitest";
import { InMemoryNdrRepository } from "../../src/repositories/InMemoryNdrRepository.js";
import { ChatService } from "../../src/services/chat/ChatService.js";
import { buildAgent, FakeTms, fakeNdr, TEST_NOW } from "../helpers/agentHarness.js";

async function setup() {
  const events = new InMemoryNdrRepository();
  await events.upsertMany([fakeNdr("CUSTOMER_NOT_REACHABLE")]);
  const { service, repository } = buildAgent(new FakeTms(fakeNdr("CUSTOMER_NOT_REACHABLE")));
  let now = TEST_NOW;
  const chat = new ChatService(repository, events, service, "key", () => now);
  return { chat, repository, later: (ms: number) => (now += ms) };
}

describe("ChatService", () => {
  it("opens a demo chat, stores only the token hash and hides personal data", async () => {
    const { chat, repository } = await setup();
    const token = await chat.startDemo();
    const view = await chat.send(token, "tomorrow evening");
    expect(view.messages.at(-1)?.from).toBe("agent");
    expect(JSON.stringify(view)).not.toMatch(/Rao|9000012345|Old Road/);
    expect(JSON.stringify(await repository.list())).not.toContain(token);
  });

  it("revokes the old link and expires links after 7 days", async () => {
    const { chat, repository, later } = await setup();
    const first = await chat.startDemo();
    const second = await chat.createLink((await repository.list())[0]!.id);
    await expect(chat.view(first)).rejects.toThrow("not valid");
    await expect(chat.view(second)).resolves.toBeDefined();
    later(8 * 24 * 60 * 60 * 1000);
    await expect(chat.view(second)).rejects.toThrow("not valid");
  });
});
