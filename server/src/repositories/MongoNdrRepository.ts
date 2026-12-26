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

  async countByReason(): Promise<{ key: string; total: number }[]> {
    const rows = await NdrEventModel.aggregate<{ _id: string; total: number }>([
      { $group: { _id: "$reason_code", total: { $sum: 1 } } },
      { $sort: { total: -1 } },
    ]);
    return rows.map((row) => ({ key: row._id, total: row.total }));
  }

  async findByAwb(awb: string): Promise<NdrEvent | undefined> {
    const found = await NdrEventModel.findOne({ awb }, { _id: 0, __v: 0, createdAt: 0, updatedAt: 0 }).sort({ attempted_at: -1 }).lean<NdrEvent>().exec();
    return found ?? undefined;
  }

  async list(limit: number): Promise<NdrEvent[]> {
    return NdrEventModel.find({}, { _id: 0, __v: 0, createdAt: 0, updatedAt: 0 }).sort({ attempted_at: -1 }).limit(limit).lean<NdrEvent[]>().exec();
  }
}
