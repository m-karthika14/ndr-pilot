/**
 * @file Abstraction over time.
 *
 * Connected to: `RateLimiter` and `TmsHttpClient` take a {@link Clock} so tests
 * can simulate minutes of waiting instantly (dependency inversion).
 */

/** The only time operations the application needs. */
export interface Clock {
  /** Current time in milliseconds since the epoch. */
  now(): number;
  /** Resolves after `ms` milliseconds. */
  sleep(ms: number): Promise<void>;
}

/** Real clock used in production. */
export const systemClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
