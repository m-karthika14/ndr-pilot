/**
 * @file Test doubles shared by the unit tests.
 *
 * Connected to: used by the files in `tests/unit`.
 */
import type { Clock } from "../../src/utils/clock.js";

/** A clock whose `sleep` advances time without really waiting. */
export class FakeClock implements Clock {
  time = 0;
  now(): number {
    return this.time;
  }
  async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setImmediate(resolve)); // let earlier callbacks run first
    this.time += ms;
  }
}

/** A JSON HTTP response. */
export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers });
}
