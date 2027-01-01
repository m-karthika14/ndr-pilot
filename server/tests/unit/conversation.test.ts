/** @file End-to-end tests of the agent: real service and graph, fake TMS. */
import { describe, expect, it } from "vitest";
import { TmsUnavailableError } from "../../src/services/tms/errors.js";
import { ReminderService } from "../../src/services/conversation/ReminderService.js";
import { isOptOut, understandByRules } from "../../src/services/understanding/rules.js";
import { maskPii } from "../../src/services/safety/pii.js";
import { buildAgent, TEST_NOW, FakeTms, fakeNdr } from "../helpers/agentHarness.js";

async function chat(tms: FakeTms, turns: string[], now?: () => number) {
  const agent = buildAgent(tms, undefined, now);
  const { id, messages } = await agent.service.start("AWB1", "key");
  const replies: string[][] = [messages];
  for (const turn of turns) replies.push(await agent.service.receive(id, turn));
  return { ...agent, id, replies, conversation: (await agent.repository.get(id))! };
}

describe("conversation agent", () => {
  it("writes only after the customer confirms", async () => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_NOT_REACHABLE"));
    const { service, id } = await chat(tms, ["Deliver tomorrow evening"]);
    expect(tms.writes).toHaveLength(0);
    await service.receive(id, "yes");
    await service.receive(id, "yes");
    expect(tms.writes.map((w) => w.operation)).toEqual(["reattempt"]);
  });

  it("does not reopen the questions after the booking is done", async () => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_REFUSED"));
    const { replies, conversation } = await chat(tms, ["tomorrow morning", "yes", "yes", "ok", "hmm"]);
    for (const reply of replies.slice(3)) expect(reply[0]).toContain("all set");
    expect(conversation.status).toBe("resolved");
    expect(tms.writes).toHaveLength(1);
  });

  it("still lets the customer change a booking", async () => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_REFUSED"));
    await chat(tms, ["tomorrow morning", "yes", "make it evening", "yes"]);
    expect(tms.writes.map((w) => w.body.slot)).toEqual(["morning", "evening"]);
  });

  it("never books a Sunday or more than 3 days ahead", async () => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_NOT_REACHABLE"));
    const { replies } = await chat(tms, ["Sunday morning", "yes"]);
    expect(tms.writes).toHaveLength(0);
    expect(replies[1]![0]).toContain("3 days");
  });

  it.each([
    ["could you bring it tomorrow after lunch", "afternoon"],
    ["tmrw eve", "evening"],
  ])("reads the time of day in %s", async (text, slot) => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_NOT_REACHABLE"));
    await chat(tms, [text, "yes"]);
    expect(tms.writes[0]!.body).toMatchObject({ date: "2026-12-22", slot });
  });

  it("reads an address that starts with 'ghar number'", async () => {
    const tms = new FakeTms(fakeNdr("ADDRESS_ISSUE"));
    await chat(tms, ["ghar number 45 gandhi nagar, mandir ke paas, pin 411021", "haan"]);
    expect(tms.writes[0]!.body).toMatchObject({ landmark: "mandir", pincode: "411021" });
  });

  it("asks again for an unserviceable pincode", async () => {
    const tms = new FakeTms(fakeNdr("ADDRESS_ISSUE"));
    const { replies } = await chat(tms, ["House 5, MG Road, near Temple, pincode 999999", "411021", "yes"]);
    expect(replies[1]![0]).toContain("don't deliver");
    expect(tms.writes[0]!.body).toMatchObject({ line1: "House 5, MG Road", landmark: "Temple", pincode: "411021" });
  });

  it("sends nothing after STOP, and does not contact that phone again", async () => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_REFUSED"));
    const { service, id, replies } = await chat(tms, ["STOP"]);
    expect(replies[1]).toHaveLength(1);
    expect(await service.receive(id, "deliver tomorrow")).toEqual([]);
    expect((await service.start("AWB1", "key")).messages).toEqual([]);
    expect(tms.writes.map((w) => w.operation)).toEqual(["opt-out"]);
  });

  it("replies in the customer's script", async () => {
    const { replies } = await chat(new FakeTms(fakeNdr("COD_NOT_READY")), ["நாளை மாலை"]);
    expect(replies[1]![0]).toMatch(/[\u0B80-\u0BFF]/);
  });

  it("gives the console an English line for every message, without a model", async () => {
    const tms = new FakeTms(fakeNdr("COD_NOT_READY", "ta"));
    const { service, repository } = buildAgent(tms);
    const { id } = await service.start("AWB1", "key");
    await service.receive(id, "நாளை மாலை");
    const [opening, customer, reply] = (await repository.get(id))!.messages;
    expect(opening!.english).toMatch(/^Hi Asha, this is delivery support/);
    expect(customer!.english).toBe("Wants another delivery: tomorrow, evening");
    expect(reply!.english).toMatch(/^Just to confirm/);
  });

  it.each([
    ["en", /^Hi Asha, this is/], ["hi", /^नमस्ते Asha/], ["ta", /^வணக்கம் Asha/],
    ["hinglish", /aapke Plum order/], [null, /^Hi Asha, this is/],
  ])("opens in the TMS language %s", async (language, opening) => {
    const { service } = buildAgent(new FakeTms(fakeNdr("CUSTOMER_REFUSED", language)));
    expect((await service.start("AWB1", "key")).messages[0]).toMatch(opening);
  });

  it.each(["monday चाहिए", "Monday chahiye", "मंडे चाहिए", "सोमवार को", "somvar ko", "திங்கள் வேண்டும்", "மண்டே வேணும்"])(
    "reads the weekday in %s",
    (text) => expect(understandByRules(text)).toMatchObject({ intent: "reschedule", weekday: 1 }),
  );

  it("closes an abandoned chat without returning the parcel, and reopens on a reply", async () => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_REFUSED"));
    const { service, repository } = buildAgent(tms);
    const { id } = await service.start("AWB1", "key");
    const later = new ReminderService(repository, service, 1000, () => TEST_NOW + 100_000_000);
    await later.sweep(); // reminder
    await later.sweep(); // handoff
    await later.sweep(); // close
    expect((await repository.get(id))!.status).toBe("closed");
    expect(tms.writes).toHaveLength(0);
    await service.receive(id, "deliver tomorrow evening");
    expect((await repository.get(id))!.status).toBe("awaiting_customer");
  });

  it("keeps a handoff open when the customer replied and the team must act", async () => {
    const { service, repository } = buildAgent(new FakeTms(fakeNdr("CUSTOMER_REFUSED")));
    const { id } = await service.start("AWB1", "key");
    for (let i = 0; i < 3; i++) await service.receive(id, "hmm qwerty");
    await service.closeIfAbandoned(id);
    expect((await repository.get(id))!.status).toBe("handoff");
  });

  it.each(["no need", "Not needed, thanks", "zarurat nahi", "जरूरत नहीं", "தேவையில்லை"])(
    "checks before stopping when the customer says %s",
    async (text) => {
      const tms = new FakeTms(fakeNdr("CUSTOMER_REFUSED"));
      const { service, id, replies } = await chat(tms, [text]);
      expect(replies[1]![0]).toMatch(/stop|band|बंद|நிறுத்த/);
      expect(tms.writes).toHaveLength(0);
      await service.receive(id, "yes");
      expect(tms.writes.map((w) => w.operation)).toEqual(["opt-out"]);
    },
  );

  it("carries on when the customer does not want messages stopped", async () => {
    const tms = new FakeTms(fakeNdr("CUSTOMER_REFUSED"));
    const { service, id } = await chat(tms, ["no need", "no"]);
    expect((await service.receive(id, "tomorrow evening"))[0]).toMatch(/confirm/i);
    expect(tms.writes).toHaveLength(0);
  });

  it.each([
    ["you idiot stop", "opt_out"],
    ["useless people, message mat karo", "opt_out"],
    ["You people are useless idiots, stop wasting my time", "abusive"],
    ["bakwas band karo", "abusive"],
    ["no need to call, deliver tomorrow", "reschedule"],
  ])("reads %s as %s", (text, intent) => expect(understandByRules(text).intent).toBe(intent));

  it.each(["I didn't order this", "i didnt oder this", "मैंने यह ऑर्डर नहीं किया", "நான் இதை ஆர்டர் செய்யவில்லை"])(
    "checks who ordered before offering a return: %s",
    async (text) => {
      const tms = new FakeTms(fakeNdr("ADDRESS_ISSUE"));
      const { service, id, replies } = await chat(tms, [text]);
      expect(replies[1]![0]).toMatch(/home|घर|வீட்டில்/);
      expect(tms.writes).toHaveLength(0);
      await service.receive(id, "yes");
      expect(tms.writes.map((w) => w.operation)).toEqual(["rto"]);
    },
  );

  it.each([["My brother ordered it"], ["no"]])("keeps the parcel when someone at home ordered it: %s", async (answer) => {
    const tms = new FakeTms(fakeNdr("ADDRESS_ISSUE"));
    const { replies, service, id } = await chat(tms, ["I didn't order this", answer]);
    expect(replies[2]![0]).toContain("receive");
    await service.receive(id, "yes");
    expect(tms.writes).toHaveLength(0);
  });

  it("asks to confirm when the customer insists, and hands over when unsure", async () => {
    const insists = await chat(new FakeTms(fakeNdr("ADDRESS_ISSUE")), ["I never ordered this", "No, nobody ordered it"]);
    expect(insists.replies[2]![0]).toContain("return");
    const unsure = await chat(new FakeTms(fakeNdr("ADDRESS_ISSUE")), ["I never ordered this", "hmm qwerty"]);
    expect(unsure.conversation.status).toBe("handoff");
  });

  /** A conversation whose booking the TMS never acknowledged. */
  async function unconfirmed() {
    const tms = new FakeTms(fakeNdr("CUSTOMER_REFUSED"));
    const realWrite = tms.write.bind(tms);
    let writes = 0;
    tms.write = async () => {
      writes++;
      throw new TmsUnavailableError("down");
    };
    let clock = TEST_NOW;
    const agent = await chat(tms, ["tomorrow evening", "yes"], () => clock);
    const later = () => { clock += 10 * 60_000; return agent.service.retryWrite(agent.id); };
    const read = async () => (await agent.repository.get(agent.id))!;
    return { ...agent, tms, later, read, heal: () => { tms.write = realWrite; }, writes: () => writes };
  }

  it("retries an unconfirmed booking and tells the customer once it is saved", async () => {
    const { later, read, heal, service, id, tms } = await unconfirmed();
    await service.retryWrite(id); // not due yet
    heal();
    await later();
    await later();
    const done = await read();
    expect(tms.writes.map((w) => w.operation)).toEqual(["reattempt"]);
    expect(done.status).toBe("resolved");
    expect(done.messages.at(-1)!.text).toContain("booked");
  });

  it("gives up after three retries", async () => {
    const { later, read, writes } = await unconfirmed();
    for (let i = 0; i < 6; i++) await later();
    expect(writes()).toBe(4); // the first attempt and three retries
    expect((await read()).status).toBe("handoff");
  });

  it.each(["STOP", "no, cancel it"])("does not retry after the customer says %s", async (text) => {
    const { later, read, heal, service, id, tms } = await unconfirmed();
    heal();
    await service.receive(id, text);
    await later();
    expect(tms.writes.map((w) => w.operation)).not.toContain("reattempt");
    expect((await read()).pendingWrite).toBeUndefined();
  });

  it("follows the brand's tone, languages and allowed actions", async () => {
    const tms = new FakeTms(fakeNdr("COD_NOT_READY", "ta"));
    const { service, brands } = buildAgent(tms);
    await brands.save({ brand: "Plum", tone: "formal", allowedActions: ["reattempt"], languages: ["en"], voiceEnabled: false });
    const { id, messages } = await service.start("AWB1", "key");
    expect(messages[0]).toMatch(/^Dear Asha/);
    expect(messages[0]).not.toContain("online");
    expect((await service.receive(id, "I will pay online"))[0]).toContain("isn't available");
    await service.receive(id, "yes");
    expect(tms.writes).toHaveLength(0);
  });

  it("tells abuse apart from an opt-out", () => {
    expect(isOptOut("STOP.")).toBe(true);
    expect(isOptOut("stop wasting my time")).toBe(false);
    expect(understandByRules("stop wasting my time").intent).toBe("abusive");
  });

  it("keeps personal data out of LLM prompts", () => {
    const masked = maskPii("I am Asha, 9000012345, Flat 302, pincode 411021", ["Asha Rao"]);
    for (const secret of ["Asha", "9000012345", "302", "411021"]) expect(masked).not.toContain(secret);
  });
});
