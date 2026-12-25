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
  return { chat, service, repository, later: (ms: number) => (now += ms) };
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

  it("offers one voice call after no reply, and uses the same confirmation rules", async () => {
    const { chat, service, repository } = await setup();
    const token = await chat.startDemo();
    const { id } = (await repository.list())[0]!;
    await service.followUp(id);
    expect((await chat.view(token)).call).toBe("none");
    await service.followUp(id);
    expect((await chat.view(token)).call).toBe("ringing");
    await chat.call(token, "start");
    await chat.send(token, "tomorrow evening", "voice");
    const view = await chat.send(token, "yes", "voice");
    expect(view.status).toBe("resolved");
    expect(view.messages.at(-1)).toMatchObject({ from: "agent", channel: "voice" });
    await chat.call(token, "end");
    await expect(service.requestVoiceCall(id)).rejects.toThrow();
  });

  it("never calls after STOP", async () => {
    const { chat, service, repository } = await setup();
    const token = await chat.startDemo();
    await chat.send(token, "STOP");
    await expect(service.requestVoiceCall((await repository.list())[0]!.id)).rejects.toThrow("not open");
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
