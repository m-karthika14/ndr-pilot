/**
 * @file Typed wrapper with one method per TMS endpoint.
 *
 * Connected to: built on `TmsHttpClient`; created by `TmsClientRegistry`; used
 * by `NdrIngestionService` (reads) and `TmsActionService` (writes).
 */
import type { Priority } from "./RateLimiter.js";
import type { TmsHttpClient } from "./TmsHttpClient.js";
import type { NdrEvent, NdrPage, PincodeCheck, Shipment } from "./types.js";

export class TmsClient {
  constructor(private readonly http: TmsHttpClient) {}

  /** One page of NDR events. */
  listNdr(status: "open" | "closed", page: number, priority: Priority = "background"): Promise<NdrPage> {
    return this.http.request<NdrPage>(`/v1/ndr?status=${status}&page=${page}&per_page=50`, { priority });
  }

  /** The NDR event for one shipment, or undefined if there is none. */
  async getNdrByAwb(awb: string): Promise<NdrEvent | undefined> {
    const page = await this.http.request<NdrPage>(`/v1/ndr?awb=${encodeURIComponent(awb)}`);
    return page.data[0];
  }

  /** Current shipment state, used to verify writes. */
  getShipment(awb: string): Promise<Shipment> {
    return this.http.request<Shipment>(`/v1/shipments/${encodeURIComponent(awb)}`);
  }

  /** Whether a pincode is well formed and served. */
  checkPincode(pincode: string): Promise<PincodeCheck> {
    return this.http.request<PincodeCheck>(`/v1/pincodes/${encodeURIComponent(pincode)}`);
  }

  /** Sends one write. Call `TmsActionService` instead of using this directly. */
  write(awb: string, operation: string, body: unknown, idempotencyKey: string): Promise<Shipment> {
    return this.http.request<Shipment>(`/v1/shipments/${encodeURIComponent(awb)}/${operation}`, {
      method: "POST",
      body,
      idempotencyKey,
    });
  }
}
