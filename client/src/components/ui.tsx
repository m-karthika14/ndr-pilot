/**
 * @file Small shared pieces of the console: labels, status badge, metric tiles
 * and the page frame.
 *
 * Connected to: used by the pages.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Metrics } from "../types";

/** "CUSTOMER_NOT_REACHABLE" becomes "Customer not reachable". */
export const label = (value: string) => value.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

export const LANGUAGES: Record<string, string> = { en: "English", hinglish: "Hinglish", hi: "Hindi", ta: "Tamil" };

const STATUS_STYLE: Record<string, string> = {
  awaiting_customer: "bg-amber-100 text-amber-800",
  resolved: "bg-emerald-100 text-emerald-800",
  handoff: "bg-rose-100 text-rose-800",
  opted_out: "bg-slate-200 text-slate-700",
  closed: "bg-slate-200 text-slate-700",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status] ?? ""}`}>{label(status)}</span>;
}

export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <header className="mb-5 flex items-center justify-between">
        <Link to="/ops" className="text-sm font-semibold text-indigo-700">NDR Pilot</Link>
        <h1 className="text-lg font-semibold">{title}</h1>
      </header>
      {children}
    </div>
  );
}

export function MetricTiles({ metrics }: { metrics: Metrics }) {
  const tiles: [string, string | number][] = [
    ["NDR events", metrics.ndrEvents],
    ["Contacted", metrics.contacted],
    ["Resolved", metrics.resolved],
    ["Rescued", metrics.rescued],
    ["Rescued %", `${metrics.rescuedPercent}%`],
    ["Median time to resolve", metrics.medianMinutesToResolve === null ? "—" : metrics.medianMinutesToResolve < 1 ? "< 1 min" : `${metrics.medianMinutesToResolve} min`],
    ["Awaiting reply", metrics.pending],
    ["Needs a human", metrics.handoffs],
    ["Returns", metrics.returns],
    ["Opt-outs", metrics.optOuts],
    ["Replied", metrics.responded],
    ["Failed writes", metrics.failedWrites],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {tiles.map(([name, value]) => (
        <div key={name} className="rounded-lg border border-slate-200 bg-white p-3">
          <dt className="text-xs text-slate-500">{name}</dt>
          <dd className="mt-1 text-2xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
