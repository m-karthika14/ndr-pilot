/** @file Tests `TmsHttpClient`: which failures are retried and how. */
import { describe, expect, it, vi } from "vitest";
import { TmsRejectedError, TmsUnavailableError } from "../../src/services/tms/errors.js";
import { RateLimiter } from "../../src/services/tms/RateLimiter.js";
import { TmsHttpClient } from "../../src/services/tms/TmsHttpClient.js";
import { FakeClock, json } from "../helpers/fakes.js";

function build(fetchFn: typeof fetch, clock = new FakeClock()) {
  const limiter = new RateLimiter(30, 60_000, clock);
  return new TmsHttpClient({ baseUrl: "http://tms", apiKey: "k", limiter, clock, fetchFn, maxAttempts: 3 });
}

describe("TmsHttpClient", () => {
  it("retries network errors and 500s with the same idempotency key", async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new Error("ECONNRESET"))
      .mockResolvedValueOnce(json(500, {}))
      .mockResolvedValueOnce(json(200, { ok: 1 }));
    await expect(build(fetchFn).request("/x", { method: "POST", body: {}, idempotencyKey: "a1" })).resolves.toEqual({ ok: 1 });
    const keys = fetchFn.mock.calls.map((call) => call[1].headers["idempotency-key"]);
    expect(keys).toEqual(["a1", "a1", "a1"]);
  });

  it("honours Retry-After on 429", async () => {
    const clock = new FakeClock();
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(json(429, {}, { "retry-after": "20" }))
      .mockResolvedValueOnce(json(200, {}));
    await build(fetchFn, clock).request("/x");
    expect(clock.now()).toBeGreaterThanOrEqual(20_000);
  });

  it("does not retry a 4xx", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(422, { error: { code: "BAD_DATE", message: "no" } }));
    await expect(build(fetchFn).request("/x")).rejects.toMatchObject(new TmsRejectedError(422, "BAD_DATE", "no"));
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("reports unavailable after the last attempt", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error("ECONNRESET"));
    await expect(build(fetchFn).request("/x")).rejects.toBeInstanceOf(TmsUnavailableError);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
});
