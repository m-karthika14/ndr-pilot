/**
 * @file Hands out one `TmsClient` per API key.
 *
 * The evaluation hook sends its own `tms_api_key`, and the 30/min limit is per
 * key, so each key needs its own limiter that all its callers share.
 * Connected to: created in `server.ts`; used by ingestion and, later, by the
 * conversation service.
 */
import type { Logger } from "../../utils/logger.js";
import { RateLimiter } from "./RateLimiter.js";
import { TmsClient } from "./TmsClient.js";
import { TmsHttpClient } from "./TmsHttpClient.js";

export class TmsClientRegistry {
  private readonly clients = new Map<string, TmsClient>();

  constructor(
    private readonly baseUrl: string,
    private readonly logger?: Logger,
  ) {}

  /** Returns the cached client for a key, creating it on first use. */
  forKey(apiKey: string): TmsClient {
    let client = this.clients.get(apiKey);
    if (!client) {
      const http = new TmsHttpClient({
        baseUrl: this.baseUrl,
        apiKey,
        limiter: new RateLimiter(),
        logger: this.logger,
      });
      client = new TmsClient(http);
      this.clients.set(apiKey, client);
    }
    return client;
  }
}
