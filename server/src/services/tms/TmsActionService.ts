/**
 * @file The only path for write-backs. Guarantees that a confirmed action is
 * applied at most once, even when the TMS loses the response.
 *
 * Three protections:
 *  1. Read the shipment first and skip the write if it is already applied.
 *  2. Send an Idempotency-Key derived from the action id on every retry.
 *  3. If every attempt fails, read the shipment again before reporting.
 *
 * Connected to: uses `TmsClient`, `actions.ts` and `errors.ts`; the recovery
 * engine (next module) will call `execute()`.
 */
import { describeAction, type TmsAction } from "./actions.js";
import { TmsRejectedError, TmsUnavailableError } from "./errors.js";
import type { TmsClient } from "./TmsClient.js";
import type { Shipment } from "./types.js";

export type ActionOutcome =
  | { status: "applied" | "already_applied"; shipment: Shipment }
  | { status: "rejected"; code: string; message: string }
  /** The TMS may or may not have it: do not tell the customer it succeeded. */
  | { status: "unconfirmed" };

/** The part of `TmsClient` this service needs. */
export type ShipmentGateway = Pick<TmsClient, "getShipment" | "write">;

export class TmsActionService {
  constructor(private readonly tms: ShipmentGateway) {}

  /**
   * @param actionId Stable id of this confirmed action. Reuse it when retrying
   * the same action; use a new one when the customer confirms something new.
   */
  async execute(awb: string, actionId: string, action: TmsAction): Promise<ActionOutcome> {
    const spec = describeAction(action);
    const before = await this.tryRead(awb);
    if (before && spec.isApplied(before)) return { status: "already_applied", shipment: before };

    // The sandbox accepts a re-attempt on a returned shipment, so we block it here.
    if (before?.status === "RTO_CONFIRMED" && action.type !== "opt_out") {
      return { status: "rejected", code: "ALREADY_RTO", message: "Shipment is already marked for return" };
    }

    try {
      const shipment = await this.tms.write(awb, spec.operation, spec.body, `ndr-${actionId}`);
      return { status: "applied", shipment };
    } catch (error) {
      if (error instanceof TmsRejectedError) {
        return { status: "rejected", code: error.code, message: error.message };
      }
      if (!(error instanceof TmsUnavailableError)) throw error;
      const after = await this.tryRead(awb);
      return after && spec.isApplied(after) ? { status: "applied", shipment: after } : { status: "unconfirmed" };
    }
  }

  /** Reads the shipment, returning undefined if the TMS cannot be reached. */
  private async tryRead(awb: string): Promise<Shipment | undefined> {
    try {
      return await this.tms.getShipment(awb);
    } catch (error) {
      if (error instanceof TmsUnavailableError) return undefined;
      throw error;
    }
  }
}
