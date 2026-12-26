/**
 * @file A pretend TMS for one shipment, held in memory, that can be told to fail.
 *
 * It offers the same four calls as `TmsClient`, so the real agent and the real
 * write logic run against it unchanged. It has no network access and no API key.
 * Connected to: created by `RescueLab`, one per scenario.
 */
import { TmsRejectedError, TmsUnavailableError } from "../tms/errors.js";
import type { TmsGateway } from "../conversation/ConversationService.js";
import type { NdrEvent, PincodeCheck, Shipment } from "../tms/types.js";

/**
 * none: everything works. response_lost: the change is saved but the answer
 * never arrives. tms_down: the write fails and nothing is saved. rejected: the
 * TMS refuses the request.
 */
export const FAILURES = ["none", "response_lost", "tms_down", "rejected"] as const;
export type Failure = (typeof FAILURES)[number];

export interface SimulatedWrite {
  operation: string;
  body: unknown;
  idempotencyKey: string;
  result: "saved" | "saved_but_response_lost" | "not_saved" | "rejected";
}

export class SimulatedTms implements TmsGateway {
  readonly writes: SimulatedWrite[] = [];
  private readonly shipment: Shipment;

  constructor(
    private readonly ndr: NdrEvent,
    private readonly failure: Failure,
    private readonly pincodeServiceable: boolean,
  ) {
    this.shipment = {
      awb: ndr.awb, status: "NDR", payment_mode: ndr.payment_mode, address: { ...ndr.address },
      next_attempt: null, opted_out: false,
    };
  }

  async getNdrByAwb(): Promise<NdrEvent> {
    return this.ndr;
  }

  async getShipment(): Promise<Shipment> {
    return structuredClone(this.shipment);
  }

  async checkPincode(pincode: string): Promise<PincodeCheck> {
    const valid = /^\d{6}$/.test(pincode);
    return { pincode, valid, serviceable: valid && this.pincodeServiceable };
  }

  async write(_awb: string, operation: string, body: unknown, idempotencyKey: string): Promise<Shipment> {
    const record = (result: SimulatedWrite["result"]) => this.writes.push({ operation, body, idempotencyKey, result });
    if (this.failure === "rejected") {
      record("rejected");
      throw new TmsRejectedError(422, "REJECTED", "The TMS refused the request");
    }
    if (this.failure === "tms_down") {
      record("not_saved");
      throw new TmsUnavailableError("Simulated outage");
    }
    this.apply(operation, body);
    if (this.failure === "response_lost") {
      record("saved_but_response_lost");
      throw new TmsUnavailableError("Simulated lost response");
    }
    record("saved");
    return this.getShipment();
  }

  private apply(operation: string, body: unknown): void {
    if (operation === "reattempt") this.shipment.next_attempt = body as Shipment["next_attempt"];
    if (operation === "address") this.shipment.address = body as Shipment["address"];
    if (operation === "payment-mode") {
      this.shipment.payment_mode = "PREPAID_PENDING";
      this.shipment.payment_link = "https://pay.example/simulated";
    }
    if (operation === "rto") this.shipment.status = "RTO_CONFIRMED";
    if (operation === "opt-out") this.shipment.opted_out = true;
  }
}
