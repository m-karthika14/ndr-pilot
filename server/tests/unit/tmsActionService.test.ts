/** @file Tests `TmsActionService`: no double writes, even with lost responses. */
import { describe, expect, it, vi } from "vitest";
import { TmsUnavailableError } from "../../src/services/tms/errors.js";
import { TmsActionService } from "../../src/services/tms/TmsActionService.js";
import type { Shipment } from "../../src/services/tms/types.js";

const base: Shipment = {
  awb: "A1",
  status: "NDR",
  payment_mode: "COD",
  address: { line1: "1 Road", city: "Pune", pincode: "411001" },
  next_attempt: null,
  opted_out: false,
};
const scheduled: Shipment = { ...base, status: "REATTEMPT_SCHEDULED", next_attempt: { date: "2026-12-26", slot: "morning" } };
const action = { type: "reattempt", date: "2026-12-26", slot: "morning" } as const;

describe("TmsActionService", () => {
  it("reports success when the write landed but the response was lost", async () => {
    const getShipment = vi.fn().mockResolvedValueOnce(base).mockResolvedValueOnce(scheduled);
    const write = vi.fn().mockRejectedValue(new TmsUnavailableError("lost"));
    const outcome = await new TmsActionService({ getShipment, write }).execute("A1", "c1-1", action);
    expect(outcome.status).toBe("applied");
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("does not write again when already applied", async () => {
    const write = vi.fn();
    const service = new TmsActionService({ getShipment: vi.fn().mockResolvedValue(scheduled), write });
    expect((await service.execute("A1", "c1-1", action)).status).toBe("already_applied");
    expect(write).not.toHaveBeenCalled();
  });

  it("refuses to re-attempt a shipment marked for return", async () => {
    const write = vi.fn();
    const getShipment = vi.fn().mockResolvedValue({ ...base, status: "RTO_CONFIRMED" });
    const outcome = await new TmsActionService({ getShipment, write }).execute("A1", "c1-1", action);
    expect(outcome).toMatchObject({ status: "rejected", code: "ALREADY_RTO" });
    expect(write).not.toHaveBeenCalled();
  });

  it("is unconfirmed when the effect cannot be seen", async () => {
    const service = new TmsActionService({
      getShipment: vi.fn().mockResolvedValue(base),
      write: vi.fn().mockRejectedValue(new TmsUnavailableError("down")),
    });
    expect((await service.execute("A1", "c1-1", action)).status).toBe("unconfirmed");
  });
});
