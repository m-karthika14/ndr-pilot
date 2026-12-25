/**
 * @file Cost per rescued shipment:
 * (LLM tokens + hosting share + voice + messaging) / verified rescues.
 *
 * Voice runs in the browser and chat is our own web page, so both cost nothing
 * today. Prices and the exchange rate are assumptions, shown with the result.
 * Connected to: used by `routes/opsRoutes`.
 */
import type { LlmUsage } from "../understanding/GroqInterpreter.js";

/**
 * USD per million tokens (input, output). Highest rates found for December 2026;
 * check https://groq.com/pricing before relying on them.
 */
const PRICES: Record<string, [number, number]> = {
  "openai/gpt-oss-120b": [0.33, 0.71],
  "openai/gpt-oss-20b": [0.17, 0.36],
};

export interface CostSettings {
  usdToInr: number;
  hostingInrPerMonth: number;
}

export function computeCost(input: {
  usage: (LlmUsage & { calls: number })[];
  settings: CostSettings;
  /** When the first conversation started, for the hosting share. */
  since?: string;
  rescued: number;
  now?: number;
}) {
  const { usage, settings, since, rescued, now = Date.now() } = input;
  const usd = usage.reduce((sum, u) => {
    const [inputPrice, outputPrice] = PRICES[u.model] ?? PRICES["openai/gpt-oss-120b"]!;
    return sum + (u.promptTokens * inputPrice + u.completionTokens * outputPrice) / 1_000_000;
  }, 0);
  const days = since ? Math.max((now - Date.parse(since)) / 86_400_000, 1) : 0;
  const llmInr = usd * settings.usdToInr;
  const hostingInr = (settings.hostingInrPerMonth * days) / 30;
  const totalInr = llmInr + hostingInr;
  const round = (value: number) => Math.round(value * 100) / 100;

  return {
    llmCalls: usage.reduce((n, u) => n + u.calls, 0),
    llmInr: round(llmInr),
    hostingInr: round(hostingInr),
    totalInr: round(totalInr),
    perRescueInr: rescued ? round(totalInr / rescued) : null,
    assumptions: settings,
  };
}
