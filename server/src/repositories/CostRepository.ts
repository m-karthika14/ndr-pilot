/**
 * @file `costRecords`: one entry per paid call (today, LLM calls).
 *
 * Connected to: written by `server.ts` when `GroqInterpreter` reports usage;
 * read by `routes/opsRoutes` for cost per rescue.
 */
import mongoose from "mongoose";
import type { LlmUsage } from "../services/understanding/GroqInterpreter.js";

export interface CostRepository {
  add(usage: LlmUsage): Promise<void>;
  /** Calls and tokens, summed per model. */
  totals(): Promise<(LlmUsage & { calls: number })[]>;
}

export class InMemoryCostRepository implements CostRepository {
  private readonly records: LlmUsage[] = [];

  async add(usage: LlmUsage): Promise<void> {
    this.records.push(usage);
  }

  async totals() {
    const byModel = new Map<string, LlmUsage & { calls: number }>();
    for (const r of this.records) {
      const sum = byModel.get(r.model) ?? { model: r.model, promptTokens: 0, completionTokens: 0, calls: 0 };
      sum.calls++;
      sum.promptTokens += r.promptTokens;
      sum.completionTokens += r.completionTokens;
      byModel.set(r.model, sum);
    }
    return [...byModel.values()];
  }
}

const CostRecordModel = mongoose.model(
  "CostRecord",
  new mongoose.Schema<LlmUsage>(
    { model: String, promptTokens: Number, completionTokens: Number },
    { collection: "costRecords", timestamps: true },
  ),
);

export class MongoCostRepository implements CostRepository {
  async add(usage: LlmUsage): Promise<void> {
    await CostRecordModel.create(usage);
  }

  async totals() {
    const rows = await CostRecordModel.aggregate<{ _id: string; calls: number; promptTokens: number; completionTokens: number }>([
      {
        $group: {
          _id: "$model",
          calls: { $sum: 1 },
          promptTokens: { $sum: "$promptTokens" },
          completionTokens: { $sum: "$completionTokens" },
        },
      },
    ]);
    return rows.map(({ _id, ...sums }) => ({ model: _id, ...sums }));
  }
}
