/**
 * @file HTTP transport to the TMS: authentication, rate limiting, timeouts,
 * retries with backoff, and error classification. It knows nothing about NDRs.
 *
 * Connected to: uses `RateLimiter`, `errors.ts` and `Clock`; used only by
 * `TmsClient`.
 */
import type { Logger } from "../../utils/logger.js";
import { type Clock, systemClock } from "../../utils/clock.js";
import { TmsRejectedError, TmsUnavailableError } from "./errors.js";
import type { Priority, RateLimiter } from "./RateLimiter.js";

export interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  /** Sent unchanged on every retry so the TMS can drop duplicate writes. */
  idempotencyKey?: string;
  priority?: Priority;
}

export interface TmsHttpClientOptions {
  baseUrl: string;
  apiKey: string;
  limiter: RateLimiter;
  maxAttempts?: number;
  timeoutMs?: number;
  clock?: Clock;
  fetchFn?: typeof fetch;
  logger?: Logger;
}

export class TmsHttpClient {
  private readonly maxAttempts: number;
  private readonly timeoutMs: number;
  private readonly clock: Clock;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: TmsHttpClientOptions) {
    this.maxAttempts = options.maxAttempts ?? 8; // connection resets are frequent on this sandbox
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.clock = options.clock ?? systemClock;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  /**
   * Sends one logical request, retrying transient failures.
   *
   * @throws {TmsRejectedError} on a 4xx other than 429.
   * @throws {TmsUnavailableError} when all attempts fail.
   */
  async request<T>(path: string, request: RequestOptions = {}): Promise<T> {
    let lastFailure = "no attempt made";
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      await this.options.limiter.acquire(request.priority ?? "live");
      try {
        const response = await this.send(path, request);
        if (response.ok) return (await response.json()) as T;
        if (response.status === 429) {
          const seconds = Number(response.headers.get("retry-after")) || 5;
          this.options.limiter.pause(seconds * 1000);
        } else if (response.status < 500) {
          throw await this.toRejection(response);
        }
        lastFailure = `HTTP ${response.status}`;
      } catch (error) {
        if (error instanceof TmsRejectedError) throw error;
        lastFailure = error instanceof Error ? error.message : String(error);
      }
      this.options.logger?.warn({ path, attempt, lastFailure }, "TMS attempt failed");
      if (attempt < this.maxAttempts) await this.clock.sleep(this.backoffMs(attempt));
    }
    throw new TmsUnavailableError(`${path} failed after ${this.maxAttempts} attempts: ${lastFailure}`);
  }

  /** Performs a single HTTP attempt with a timeout. */
  private send(path: string, request: RequestOptions): Promise<Response> {
    const headers: Record<string, string> = { authorization: `Bearer ${this.options.apiKey}` };
    if (request.body !== undefined) headers["content-type"] = "application/json";
    if (request.idempotencyKey) headers["idempotency-key"] = request.idempotencyKey;
    return this.fetchFn(this.options.baseUrl + path, {
      method: request.method ?? "GET",
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }

  /** Converts the TMS error envelope `{error:{code,message}}` into an exception. */
  private async toRejection(response: Response): Promise<TmsRejectedError> {
    const body = (await response.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
    return new TmsRejectedError(
      response.status,
      body.error?.code ?? "UNKNOWN",
      body.error?.message ?? `TMS returned ${response.status}`,
    );
  }

  /** Exponential backoff (300 ms doubling, capped at 4 s) with jitter. */
  private backoffMs(attempt: number): number {
    const ceiling = Math.min(300 * 2 ** (attempt - 1), 4_000);
    return ceiling / 2 + Math.random() * (ceiling / 2);
  }
}
