/**
 * @file Every conversation, with search and filters.
 *
 * Connected to: route `/ops/conversations` in `App`; uses `ConversationTable`.
 */
import { useState } from "react";
import { api } from "../api";
import ConversationTable from "../components/ConversationTable";
import { field, label, LANGUAGES, Page } from "../components/ui";
import { useLive } from "../hooks";
import type { Summary } from "../types";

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

export default function Conversations() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  const { data, error } = useLive(() => api<{ total: number; data: Summary[] }>(`/conversations?${query}`), query);
  const set = (key: string, value: string) => setFilters((current) => ({ ...current, [key]: value }));

  return (
    <Page title="Conversations" subtitle={data ? `${data.total} conversations` : undefined} error={error}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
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
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" onChange={(e) => set("takeover", e.target.checked ? "true" : "")} />
          Taken over
        </label>
      </div>
      <ConversationTable rows={data?.data} empty="No conversations match." />
    </Page>
  );
}
