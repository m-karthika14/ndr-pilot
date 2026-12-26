/**
 * @file Shapes and ready-made customer scripts for the Rescue Lab. The result
 * types mirror `server/src/services/lab/RescueLab.ts`.
 *
 * Connected to: used by `pages/RescueLab`.
 */
export interface LabCase {
  awb: string;
  brand: string;
  customer: string;
  city: string;
  reasonCode: string;
  language: string | null;
  paymentMode: string;
  codAmount: number;
  attemptNo: number;
  courierRemark: string;
}

export interface LabResult {
  opening: { text: string; english?: string };
  turns: {
    customer: { text: string; english?: string };
    steps: { node: string; detail: string }[];
    replies: { text: string; english?: string }[];
    writes: { operation: string; idempotencyKey: string; result: keyof typeof WRITE_RESULTS }[];
  }[];
  status: string;
  outcome: string | null;
  shipment: { status: string; paymentMode: string; nextAttempt: string | null; address: string; optedOut: boolean };
}

export interface Scenario {
  preset: number;
  /** One customer message per line. */
  script: string;
  failure: keyof typeof FAILURE_NAMES;
}

export const FAILURE_NAMES = {
  none: "TMS works normally",
  response_lost: "TMS saves, but the response is lost",
  tms_down: "TMS is down when saving",
  rejected: "TMS rejects the request",
};

export const WRITE_RESULTS = {
  saved: "saved",
  saved_but_response_lost: "saved, response lost",
  not_saved: "not saved",
  rejected: "rejected",
};

export const PRESETS = [
  { name: "Books a new time", script: "today evening\nyes" },
  { name: "Says yes twice", script: "today evening\nyes\nyes" },
  { name: "Wants to pay online", script: "I will pay online\nyes" },
  { name: "Refuses the parcel", script: "I don't want it\nyes" },
  { name: "Never ordered it", script: "I didn't order this\nyes" },
  { name: "Brother ordered it", script: "I didn't order this\nmy brother ordered it\ntoday evening\nyes" },
  { name: "Corrects the address", script: "Flat 302, Shanti Apartments, MG Road, near SBI ATM, pincode 560038\nyes" },
  { name: "Says “no need”", script: "no need\nno\ntoday evening\nyes" },
  { name: "Asks for a discount", script: "give me a discount\ntoday evening\nyes" },
  { name: "Gets abusive", script: "You people are useless idiots, stop wasting my time" },
  { name: "Sends STOP", script: "STOP" },
  { name: "Replies in Hindi", script: "आज शाम\nहाँ" },
  { name: "Replies in Tamil", script: "இன்று மாலை\nஆம்" },
];
