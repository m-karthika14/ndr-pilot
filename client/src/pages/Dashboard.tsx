/**
 * @file Live overview: metrics, filters and the conversation list.
 *
 * Connected to: route `/ops` in `App`; uses `api`, `useLive` and `components/ui`.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { label, LANGUAGES, MetricTiles, Page, StatusBadge } from "../components/ui";
import { useLive } from "../hooks";
import type { Metrics, Summary } from "../types";

const FILTERS: Record<string, { name: string; options: string[] }> = {
  status: { name: "Status", options: ["awaiting_customer", "resolved", "handoff", "closed", "opted_out"] },
  reasonCode: {
    name: "Reason",
    options: ["CUSTOMER_NOT_REACHABLE", "ADDRESS_ISSUE", "FUTURE_DELIVERY_REQUESTED", "CUSTOMER_REFUSED", "COD_NOT_READY"],
  },
  language: { name: "Language", options: Object.keys(LANGUAGES) },
  brand: {
    name: "Brand",
    options: ["Bewakoof", "boAt", "Bombay Shaving Co", "Lenskart Lite", "Mamaearth", "Plum", "Snitch", "Sugar Cosmetics", "The Souled Store", "Wakefit"],
  },
};

export default function Dashboard() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  const { data, error } = useLive(
    () => Promise.all([api<Metrics>("/metrics"), api<{ total: number; data: Summary[] }>(`/conversations?${query}`)]),
    query,
  );
  const [metrics, list] = data ?? [];
  const set = (key: string, value: string) => setFilters((current) => ({ ...current, [key]: value }));
  const field = "rounded border border-slate-300 bg-white p-2 text-sm";

  return (
    <Page title="Operations">
      {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
      {metrics && <MetricTiles metrics={metrics} />}

      <div className="my-4 flex flex-wrap items-center gap-2">
        <input aria-label="Search AWB" placeholder="Search AWB" className={field} onChange={(e) => set("search", e.target.value)} />
        {Object.entries(FILTERS).map(([key, { name, options }]) => (
          <select key={key} aria-label={name} className={field} onChange={(e) => set(key, e.target.value)}>
            <option value="">{name}: all</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {key === "language" ? LANGUAGES[option] : key === "brand" ? option : label(option)}
              </option>
            ))}
          </select>
        ))}
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" onChange={(e) => set("takeover", e.target.checked ? "true" : "")} />
          Taken over
        </label>
        <span className="ml-auto text-sm text-slate-500">{list ? `${list.total} conversations` : "Loading…"}</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs text-slate-600">
            <tr>
              {["AWB", "Customer", "Brand", "Reason", "Language", "Status", "Outcome", "Updated"].map((heading) => (
                <th key={heading} className="p-2 font-medium">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list?.data.map((row) => (
              <tr key={row.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="p-2"><Link className="text-indigo-700 underline" to={`/ops/conversations/${row.id}`}>{row.awb}</Link></td>
                <td className="p-2">{row.customer}, {row.city}</td>
                <td className="p-2">{row.brand}</td>
                <td className="p-2">{label(row.reasonCode)}</td>
                <td className="p-2">{LANGUAGES[row.language] ?? row.language}</td>
                <td className="p-2"><StatusBadge status={row.status} />{row.humanTakeover && <span className="ml-1 text-xs text-indigo-700">human</span>}</td>
                <td className="p-2">{row.outcome ? label(row.outcome) : "—"}</td>
                <td className="p-2 whitespace-nowrap">{new Date(row.updatedAt).toLocaleString()}</td>
              </tr>
            ))}
            {list && !list.data.length && (
              <tr><td colSpan={8} className="p-6 text-center text-slate-500">No conversations match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
