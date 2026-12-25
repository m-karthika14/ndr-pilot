/**
 * @file Storage contract for NDR events.
 *
 * Connected to: `NdrIngestionService` writes through this interface;
 * `ndrRoutes` reads through it. Implemented by `InMemoryNdrRepository` and
 * `MongoNdrRepository`, chosen in `server.ts`.
 */
import type { NdrEvent } from "../services/tms/types.js";

export interface NdrRepository {
  /** Inserts or updates by `ndr_id`; returns how many were new. */
  upsertMany(events: NdrEvent[]): Promise<number>;
  count(): Promise<number>;
  /** Newest attempts first. */
  list(limit: number): Promise<NdrEvent[]>;
}
