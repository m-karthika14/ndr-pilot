/**
 * @file Sliding-window rate limiter with two priorities.
 *
 * The TMS allows 30 requests a minute per API key. Every attempt, retries
 * included, takes one slot here first.
 * Connected to: `TmsClientRegistry` creates one limiter per key; `TmsHttpClient`
 * calls `acquire()` before each request and `pause()` after a 429.
 */
import { type Clock, systemClock } from "../../utils/clock.js";

/** "live" calls serve a waiting customer and jump ahead of "background" polling. */
export type Priority = "live" | "background";

export class RateLimiter {
  private readonly sent: number[] = [];
  private readonly queues: Record<Priority, (() => void)[]> = { live: [], background: [] };
  private pausedUntil = 0;
  private draining = false;

  constructor(
    private readonly limit = 30,
    private readonly windowMs = 60_000,
    private readonly clock: Clock = systemClock,
  ) {}

  /** Resolves when the caller may send one request. */
  acquire(priority: Priority = "live"): Promise<void> {
    return new Promise((resolve) => {
      this.queues[priority].push(resolve);
      void this.drain();
    });
  }

  /** Blocks all requests for `ms`, used for the server's `Retry-After`. */
  pause(ms: number): void {
    this.pausedUntil = Math.max(this.pausedUntil, this.clock.now() + ms);
  }

  /** Releases queued callers one at a time as slots become free. */
  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    while (this.queues.live.length || this.queues.background.length) {
      const wait = this.waitTime();
      if (wait > 0) {
        await this.clock.sleep(wait);
        continue; // re-check: a live call may have arrived while sleeping
      }
      const next = this.queues.live.shift() ?? this.queues.background.shift();
      this.sent.push(this.clock.now());
      next?.();
    }
    this.draining = false;
  }

  /** Milliseconds until a slot is free; 0 if one is free now. */
  private waitTime(): number {
    const now = this.clock.now();
    while (this.sent.length && this.sent[0]! <= now - this.windowMs) this.sent.shift();
    const windowWait = this.sent.length < this.limit ? 0 : this.sent[0]! + this.windowMs - now;
    return Math.max(windowWait, this.pausedUntil - now, 0);
  }
}
