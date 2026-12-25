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
  messages: { from: "agent" | "customer" | "operator"; text: string; at: string }[];
  timeline: { at: string; event: string; detail?: string }[];
}

export interface Metrics {
  ndrEvents: number;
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
}
