/**
 * @file Describes each kind of write-back: endpoint, body, and how to tell from
 * the shipment whether it has already happened.
 *
 * Adding a new action means adding a case here; `TmsActionService` does not
 * change (open/closed principle).
 * Connected to: used by `TmsActionService`; later, the recovery engine will
 * produce {@link TmsAction} values.
 */
import type { Address, Shipment, Slot } from "./types.js";

export type TmsAction =
  | { type: "reattempt"; date: string; slot: Slot; note?: string }
  | { type: "address"; address: Address }
  | { type: "prepaid" }
  | { type: "rto"; reason: string }
  | { type: "opt_out" };

export interface ActionSpec {
  /** Last path segment of `POST /v1/shipments/{awb}/...`. */
  operation: string;
  body: unknown;
  /** True when the shipment already shows the effect of this action. */
  isApplied(shipment: Shipment): boolean;
}

/** Translates an action into its TMS specification. */
export function describeAction(action: TmsAction): ActionSpec {
  switch (action.type) {
    case "reattempt":
      return {
        operation: "reattempt",
        body: { date: action.date, slot: action.slot, note: action.note ?? "" },
        isApplied: (s) => s.next_attempt?.date === action.date && s.next_attempt.slot === action.slot,
      };
    case "address":
      return {
        operation: "address",
        body: action.address,
        isApplied: (s) =>
          s.address.line1 === action.address.line1 &&
          s.address.pincode === action.address.pincode &&
          (s.address.landmark ?? "") === (action.address.landmark ?? ""),
      };
    case "prepaid":
      return {
        operation: "payment-mode",
        body: { mode: "prepaid" },
        isApplied: (s) => s.payment_mode.startsWith("PREPAID"),
      };
    case "rto":
      return { operation: "rto", body: { reason: action.reason }, isApplied: (s) => s.status === "RTO_CONFIRMED" };
    case "opt_out":
      return { operation: "opt-out", body: {}, isApplied: (s) => s.opted_out };
  }
}
