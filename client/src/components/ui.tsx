/**
 * @file Shared building blocks of the console: labels, page header, card, stat
 * tile and status badge.
 *
 * Connected to: used by the pages.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import BackButton from "./BackButton";

/** "CUSTOMER_NOT_REACHABLE" becomes "Customer not reachable". */
export const label = (value: string) => value.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

export const LANGUAGES: Record<string, string> = { en: "English", hinglish: "Hinglish", hi: "Hindi", ta: "Tamil" };

/** Badges always carry text, so colour is never the only signal. */
const STATUS_STYLE: Record<string, string> = {
  awaiting_customer: "bg-amber-50 text-amber-800 ring-amber-200",
  resolved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  handoff: "bg-rose-50 text-rose-800 ring-rose-200",
  opted_out: "bg-slate-100 text-slate-700 ring-slate-200",
  closed: "bg-slate-100 text-slate-700 ring-slate-200",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLE[status] ?? ""}`}>
      {label(status)}
    </span>
  );
}

export function Page({ title, subtitle, actions, error, children }: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl p-5 lg:p-8">
      <BackButton fallback="/ops" className="-ml-2 mb-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions}
      </header>
      {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {children}
    </div>
  );
}

export function Card({ title, note, className = "", children }: { title?: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
      {title && <h2 className="text-sm font-semibold">{title}</h2>}
      {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ name, value, note }: { name: string; value: string | number; note?: string }) {
  return (
    <Card>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{name}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
    </Card>
  );
}

/** A clearly clickable "View" button that opens a row's detail page. */
export function ViewButton({ to, awb }: { to: string; awb: string }) {
  return (
    <Link to={to} aria-label={`View ${awb}`}
      className="inline-block rounded-lg border border-blue-700 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-700 hover:text-white">
      View
    </Link>
  );
}

export const field = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

/** An on/off control; the name is struck through when off. */
export function Switch({ on, name, onChange }: { on: boolean; name: string; onChange: () => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={onChange} className="flex items-center gap-2 text-sm">
      <span aria-hidden className={`flex h-5 w-9 rounded-full p-0.5 transition ${on ? "bg-emerald-600" : "bg-slate-300"}`}>
        <span className={`size-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
      <span className={on ? "" : "text-slate-400 line-through"}>{name}</span>
    </button>
  );
}
