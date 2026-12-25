/** @file Tests pagination, de-duplication and masking of NDR events. */
import { describe, expect, it, vi } from "vitest";
import { InMemoryNdrRepository } from "../../src/repositories/InMemoryNdrRepository.js";
import { NdrIngestionService } from "../../src/services/ndr/NdrIngestionService.js";
import type { NdrEvent } from "../../src/services/tms/types.js";
import { toPublicNdr } from "../../src/utils/mask.js";

const event = (id: string) =>
  ({
    ndr_id: id,
    attempted_at: "2026-12-22T00:00:00Z",
    customer: { name: "Asha Rao", phone: "9000012345", preferred_language: "hi" },
    address: { line1: "1 Road", city: "Pune", pincode: "411001" },
  }) as NdrEvent;

describe("NdrIngestionService", () => {
  it("follows next_page to the end and does not duplicate on a second run", async () => {
    const listNdr = vi.fn(async (_status: string, page: number) => ({
      data: [event(`n${page}`)],
      page,
      per_page: 50,
      total: 3,
      next_page: page < 3 ? page + 1 : null,
    }));
    const service = new NdrIngestionService({ listNdr }, new InMemoryNdrRepository());
    expect(await service.syncOpen()).toEqual({ pages: 3, fetched: 3, created: 3 });
    expect((await service.syncOpen()).created).toBe(0);
  });

  it("masks personal data", () => {
    const text = JSON.stringify(toPublicNdr(event("n1")));
    expect(text).not.toContain("9000012345");
    expect(text).not.toContain("1 Road");
    expect(text).not.toContain("Rao");
  });
});
