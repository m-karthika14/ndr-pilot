/**
 * @file Shapes returned by the ops API.
 * Mirrors `server/src/services/ops/views.ts` and `metrics.ts`.
 */
export interface Summary {
  id: string;
  awb: string;
  brand: string;
  customer: string;
  city: string;
  reasonCode: string;
  language: string;
  status: string;
  outcome: string | null;
  humanTakeover: boolean;
  source: string;
  updatedAt: string;
}

export interface Detail extends Summary {
  voice: "none" | "waiting" | "active" | "ended" | "declined";
  messages: { from: "agent" | "customer" | "operator"; text: string; at: string; channel?: "voice"; english?: string }[];
  timeline: { at: string; event: string; detail?: string }[];
}

export interface Group {
  key: string;
  total: number;
  rescued?: number;
}

export interface Metrics {
  ndrEvents: number;
  conversations: number;
  contacted: number;
  responded: number;
  resolved: number;
  rescued: number;
  rescuedPercent: number;
  medianMinutesToResolve: number | null;
  pending: number;
  handoffs: number;
  returns: number;
  optOuts: number;
  failedWrites: number;
  byReason: Group[];
  byStatus: Group[];
  byLanguage: Group[];
  byBrand: Group[];
  byDay: Group[];
  eventsByReason: Group[];
  cost: {
    llmCalls: number;
    llmInr: number;
    hostingInr: number;
    totalInr: number;
    perRescueInr: number | null;
    assumptions: { usdToInr: number; hostingInrPerMonth: number };
  };
}

export interface NdrRow {
  ndr_id: string;
  awb: string;
  brand: string;
  reason_code: string;
  courier_remark: string;
  attempt_no: number;
  attempted_at: string;
  cod_amount: number;
  city: string;
  customer: { name: string; phone: string };
}
