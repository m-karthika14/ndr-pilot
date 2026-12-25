/**
 * @file Copies NDR events from the TMS into our store, page by page.
 *
 * Connected to: reads with `TmsClient`, writes to `NdrRepository`; scheduled by
 * `NdrPoller`. Safe to run repeatedly because events are keyed by `ndr_id`.
 */
import type { NdrRepository } from "../../repositories/NdrRepository.js";
import type { TmsClient } from "../tms/TmsClient.js";

export interface SyncResult {
  pages: number;
  fetched: number;
  created: number;
}

export class NdrIngestionService {
  constructor(
    private readonly tms: Pick<TmsClient, "listNdr">,
    private readonly repository: NdrRepository,
  ) {}

  /** Follows `next_page` until it is null, saving each page as it arrives. */
  async syncOpen(): Promise<SyncResult> {
    const result: SyncResult = { pages: 0, fetched: 0, created: 0 };
    let page: number | null = 1;
    while (page !== null) {
      const response = await this.tms.listNdr("open", page);
      result.pages++;
      result.fetched += response.data.length;
      result.created += await this.repository.upsertMany(response.data);
      page = response.next_page;
    }
    return result;
  }
}
