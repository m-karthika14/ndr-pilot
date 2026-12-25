/**
 * @file Shapes of the TMS sandbox requests and responses.
 *
 * These were recorded from the live sandbox, not guessed from the docs.
 * Connected to: imported by the TMS client, the write service, the NDR
 * repositories and the ingestion service.
 */

export type ReasonCode =
  | "CUSTOMER_NOT_REACHABLE"
  | "ADDRESS_ISSUE"
  | "FUTURE_DELIVERY_REQUESTED"
  | "CUSTOMER_REFUSED"
  | "COD_NOT_READY";

export type Slot = "morning" | "afternoon" | "evening";

export interface Address {
  line1: string;
  landmark?: string;
  city: string;
  pincode: string;
}

/** One record from `GET /v1/ndr`. */
export interface NdrEvent {
  ndr_id: string;
  awb: string;
  brand: string;
  reason_code: ReasonCode;
  courier_remark: string;
  attempt_no: number;
  attempted_at: string;
  payment_mode: string;
  cod_amount: number;
  customer: { name: string; phone: string; preferred_language: string | null };
  address: Address;
  items: { sku: string; name: string; qty: number }[];
  status?: string;
}

/** Envelope of `GET /v1/ndr`. `next_page` is null on the last page. */
export interface NdrPage {
  data: NdrEvent[];
  page: number;
  per_page: number;
  total: number;
  next_page: number | null;
}

/** Response of `GET /v1/shipments/{awb}` and of the write endpoints. */
export interface Shipment {
  awb: string;
  status: string;
  payment_mode: string;
  payment_link?: string | null;
  address: Address;
  next_attempt: { date: string; slot: Slot } | null;
  opted_out: boolean;
  timeline?: { at: string; event: string; detail: string }[];
}

/** Response of `GET /v1/pincodes/{pincode}`. */
export interface PincodeCheck {
  pincode: string;
  valid: boolean;
  serviceable: boolean;
}
