/**
 * @file Table of conversations, each row linking to its detail page.
 *
 * Connected to: used by `pages/Conversations` and `pages/Attention`.
 */
import { Link } from "react-router-dom";
import type { Summary } from "../types";
import { label, LANGUAGES, StatusBadge, ViewButton } from "./ui";

export default function ConversationTable({ rows, empty }: { rows?: Summary[]; empty: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {["Shipment", "Customer", "Brand", "Reason", "Language", "Status", "Outcome", "Updated"].map((heading) => (
              <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows?.map((row) => (
            <tr key={row.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
              <td className="px-4 py-3">
                <Link className="mb-2 block font-medium text-blue-700 hover:underline" to={`/ops/conversations/${row.id}`}>{row.awb}</Link>
                <ViewButton to={`/ops/conversations/${row.id}`} awb={row.awb} />
              </td>
              <td className="px-4 py-3">{row.customer}<span className="block text-xs text-slate-500">{row.city}</span></td>
              <td className="px-4 py-3">{row.brand}</td>
              <td className="px-4 py-3">{label(row.reasonCode)}</td>
              <td className="px-4 py-3">{LANGUAGES[row.language] ?? row.language}</td>
              <td className="px-4 py-3">
                <StatusBadge status={row.status} />
                {row.humanTakeover && <span className="ml-1 text-xs font-medium text-blue-700">Human</span>}
              </td>
              <td className="px-4 py-3">{row.outcome ? label(row.outcome) : "—"}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                {new Date(row.updatedAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </td>
            </tr>
          ))}
          {!rows?.length && (
            <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">{rows ? empty : "Loading…"}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
