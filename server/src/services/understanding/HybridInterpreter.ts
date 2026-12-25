/**
 * @file Rules first, LLM only for what is left, with personal data masked.
 *
 * Connected to: implements `Interpreter`; uses `rules`, `GroqInterpreter` and
 * `safety/pii`; injected into the agent graph by `server.ts`.
 */
import { maskPii } from "../safety/pii.js";
import type { GroqInterpreter } from "./GroqInterpreter.js";
import { understandByRules } from "./rules.js";
import type { Interpreter, Understanding } from "./types.js";

export class HybridInterpreter implements Interpreter {
  constructor(private readonly llm?: Pick<GroqInterpreter, "classify">) {}

  async interpret(text: string, context: { names: string[]; lastQuestion: string }): Promise<Understanding> {
    const byRules = understandByRules(text);
    if (byRules.intent !== "unclear") return byRules;
    const byLlm = await this.llm?.classify(maskPii(text, context.names), maskPii(context.lastQuestion, context.names));
    // Keep any address details the parser found; the LLM never sees or returns them.
    return byLlm ? { ...byLlm, address: byRules.address } : byRules;
  }
}
