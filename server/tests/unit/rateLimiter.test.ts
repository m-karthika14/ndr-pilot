/** @file Tests `RateLimiter`: the window limit, priority and pause. */
import { describe, expect, it } from "vitest";
import { RateLimiter } from "../../src/services/tms/RateLimiter.js";
import { FakeClock } from "../helpers/fakes.js";

describe("RateLimiter", () => {
  it("never allows more than the limit in one window", async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter(30, 60_000, clock);
    const times: number[] = [];
    await Promise.all(Array.from({ length: 65 }, () => limiter.acquire().then(() => times.push(clock.now()))));
    expect(times.filter((t) => t < 60_000)).toHaveLength(30);
    expect(times.filter((t) => t < 120_000)).toHaveLength(60);
  });

  it("serves live calls before background calls", async () => {
    const limiter = new RateLimiter(1, 1_000, new FakeClock());
    const order: string[] = [];
    await Promise.all([
      limiter.acquire().then(() => order.push("first")),
      limiter.acquire("background").then(() => order.push("background")),
      limiter.acquire("live").then(() => order.push("live")),
    ]);
    expect(order).toEqual(["first", "live", "background"]);
  });

  it("waits out a pause", async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter(30, 60_000, clock);
    limiter.pause(5_000);
    await limiter.acquire();
    expect(clock.now()).toBe(5_000);
  });
});
