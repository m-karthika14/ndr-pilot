/**
 * @file `NdrRepository` backed by MongoDB.
 *
 * Connected to: implements `NdrRepository` using `NdrEventModel`; selected by
 * `server.ts` when `MONGODB_URI` is set.
 */
import { NdrEventModel } from "../models/NdrEventModel.js";
import type { NdrEvent } from "../services/tms/types.js";
import type { NdrRepository } from "./NdrRepository.js";

export class MongoNdrRepository implements NdrRepository {
  async upsertMany(events: NdrEvent[]): Promise<number> {
    if (!events.length) return 0;
    const result = await NdrEventModel.bulkWrite(
      events.map((event) => ({
        updateOne: { filter: { ndr_id: event.ndr_id }, update: { $set: event }, upsert: true },
      })),
    );
    return result.upsertedCount;
  }

  count(): Promise<number> {
    return NdrEventModel.countDocuments().exec();
  }

  async list(limit: number): Promise<NdrEvent[]> {
    return NdrEventModel.find().sort({ attempted_at: -1 }).limit(limit).lean<NdrEvent[]>().exec();
  }
}
