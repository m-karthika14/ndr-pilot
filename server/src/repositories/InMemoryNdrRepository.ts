/**
 * @file `NdrRepository` held in memory, for tests and for running without a
 * database. Data is lost on restart.
 *
 * Connected to: implements `NdrRepository`; selected by `server.ts` when
 * `MONGODB_URI` is empty.
 */
import type { NdrEvent } from "../services/tms/types.js";
import type { NdrRepository } from "./NdrRepository.js";

export class InMemoryNdrRepository implements NdrRepository {
  private readonly events = new Map<string, NdrEvent>();

  async upsertMany(events: NdrEvent[]): Promise<number> {
    const before = this.events.size;
    for (const event of events) this.events.set(event.ndr_id, event);
    return this.events.size - before;
  }

  async count(): Promise<number> {
    return this.events.size;
  }

  async countByReason(): Promise<{ key: string; total: number }[]> {
    const totals = new Map<string, number>();
    for (const e of this.events.values()) totals.set(e.reason_code, (totals.get(e.reason_code) ?? 0) + 1);
    return [...totals].map(([key, total]) => ({ key, total })).sort((a, b) => b.total - a.total);
  }

  async findByAwb(awb: string): Promise<NdrEvent | undefined> {
    return (await this.list(this.events.size)).find((event) => event.awb === awb);
  }

  async list(limit: number): Promise<NdrEvent[]> {
    return [...this.events.values()]
      .sort((a, b) => b.attempted_at.localeCompare(a.attempted_at))
      .slice(0, limit);
  }
}
