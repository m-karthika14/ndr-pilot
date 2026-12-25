/**
 * @file Runs ingestion on a timer. Polling is the primary source because the
 * TMS webhook drops events.
 *
 * Connected to: started by `server.ts`; calls `NdrIngestionService`.
 */
import type { Logger } from "../../utils/logger.js";
import type { NdrIngestionService } from "./NdrIngestionService.js";

export class NdrPoller {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly ingestion: NdrIngestionService,
    private readonly intervalMs: number,
    private readonly logger: Logger,
    /** Runs after a successful sync, e.g. outreach. */
    private readonly afterSync: () => Promise<unknown> = async () => {},
  ) {}

  /** Syncs once now, then on every interval. An interval of 0 disables polling. */
  start(): void {
    if (this.intervalMs <= 0) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  /** One sync; skipped if the previous one is still running. */
  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      this.logger.info(await this.ingestion.syncOpen(), "NDR sync finished");
      await this.afterSync();
    } catch (error) {
      this.logger.error({ err: error }, "NDR sync failed; will retry next interval");
    } finally {
      this.running = false;
    }
  }
}
