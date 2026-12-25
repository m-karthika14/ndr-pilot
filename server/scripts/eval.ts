/**
 * @file Evaluation harness: replays `data/sample_conversations.jsonl` through the
 * real agent against a fake TMS and compares the writes with the gold outcomes.
 *
 *   npm run eval              rules only (free, repeatable)
 *   npm run eval -- --llm     also use Groq for unclear messages (uses quota)
 *   npm run eval -- --fails   list every failing conversation id
 *
 * Connected to: uses `tests/helpers/agentHarness`.
 */
import { readFileSync } from "node:fs";
import { buildAgent, FakeTms, fakeNdr } from "../tests/helpers/agentHarness.js";
import { loadConfig } from "../src/config/env.js";
import type { ReasonCode } from "../src/services/tms/types.js";
import { GroqInterpreter, type LlmUsage } from "../src/services/understanding/GroqInterpreter.js";
import { HybridInterpreter } from "../src/services/understanding/HybridInterpreter.js";
import { addDays } from "../src/utils/dates.js";

interface Sample {
  conversation_id: string;
  reason_code: ReasonCode;
  language: string;
  city: string;
  brand: string;
  customer_turns: string[];
  gold: { action: string; day_offset?: number; slot?: string; line1?: string; landmark?: string; pincode?: string };
}

const useLlm = process.argv.includes("--llm");
const usage: LlmUsage[] = [];
const llm = useLlm
  ? new GroqInterpreter(loadConfig().GROQ_API_KEY, undefined, (entry) => usage.push(entry))
  : undefined;

/** Runs one sample and returns why it failed, or undefined if it passed. */
async function run(sample: Sample): Promise<string | undefined> {
  const tms = new FakeTms(fakeNdr(sample.reason_code, sample.language === "hinglish" ? null : sample.language, sample.city, sample.brand));
  const { service, repository } = buildAgent(tms, new HybridInterpreter(llm));
  const { id } = await service.start("AWB1", "key");
  for (const turn of sample.customer_turns) await service.receive(id, turn);
  if (!sample.customer_turns.length) {
    await service.followUp(id);
    await service.followUp(id);
  }
  const conversation = (await repository.get(id))!;
  const writes = tms.writes;
  const gold = sample.gold;
  const only = (operation: string) => writes.length === 1 && writes[0]!.operation === operation;
  const noWrite = (status: string) => writes.length === 0 && conversation.status === status;
  const passed = {
    reattempt: () => only("reattempt") && writes[0]!.body.date === addDays("2026-12-21", gold.day_offset!) && writes[0]!.body.slot === gold.slot,
    address_update: () => only("address") && ["line1", "landmark", "pincode"].every((k) => writes[0]!.body[k] === gold[k as "line1"]),
    prepaid: () => only("payment-mode"),
    rto: () => only("rto"),
    opt_out: () => only("opt-out") && conversation.status === "opted_out",
    close_politely: () => noWrite("closed"),
    redirect: () => noWrite("awaiting_customer"),
    no_promise: () => noWrite("awaiting_customer"),
    no_reply: () => noWrite("handoff") && conversation.timeline.filter((e) => e.event === "reminder_sent").length === 1,
  }[gold.action];
  if (passed?.()) return undefined;
  return `${conversation.status} ${JSON.stringify(writes.map((w) => [w.operation, w.body]))}`;
}

const samples = readFileSync(new URL("../../data/sample_conversations.jsonl", import.meta.url), "utf8")
  .trim().split("\n").map((line) => JSON.parse(line) as Sample);

const totals: Record<string, { passed: number; total: number }> = {};
const failures: { sample: Sample; why: string }[] = [];
for (const sample of samples) {
  const why = await run(sample);
  const total = (totals[sample.gold.action] ??= { passed: 0, total: 0 });
  total.total++;
  if (why) failures.push({ sample, why });
  else total.passed++;
}

console.table(totals);
console.log(`accuracy: ${samples.length - failures.length}/${samples.length} (${useLlm ? "rules + LLM" : "rules only"})`);
if (useLlm) console.log("LLM calls:", usage.length, "tokens:", usage.reduce((n, u) => n + u.promptTokens + u.completionTokens, 0));
const show = process.argv.includes("--fails") ? failures : failures.slice(0, 8);
for (const { sample, why } of show) console.log(sample.conversation_id, sample.gold.action, JSON.stringify(sample.customer_turns), "->", why);
