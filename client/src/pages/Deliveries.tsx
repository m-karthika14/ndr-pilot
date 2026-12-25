/**
 * @file The newest failed deliveries received from the TMS, with masked data.
 *
 * Connected to: route `/ops/deliveries` in `App`; reads `GET /api/ops/ndr`.
 */
import { Link } from "react-router-dom";
import { api } from "../api";
import { label, Page, ViewButton } from "../components/ui";
import { useLive } from "../hooks";
import type { NdrRow } from "../types";

export default function Deliveries() {
  const { data, error } = useLive(() => api<{ total: number; data: NdrRow[] }>("/ndr?limit=100"), "deliveries");

  return (
    <Page title="Failed deliveries" subtitle={data ? `Newest ${data.data.length} of ${data.total.toLocaleString()}` : undefined} error={error}>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {["Shipment", "Customer", "Brand", "Reason", "Courier remark", "Attempt", "COD", "Failed at"].map((heading) => (
                <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.data.map((row) => (
              <tr key={row.ndr_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link className="mb-2 block font-medium text-blue-700 hover:underline" to={`/ops/shipments/${row.awb}`}>{row.awb}</Link>
                  <ViewButton to={`/ops/shipments/${row.awb}`} awb={row.awb} />
                </td>
                <td className="px-4 py-3">{row.customer.name}<span className="block text-xs text-slate-500">{row.customer.phone} · {row.city}</span></td>
                <td className="px-4 py-3">{row.brand}</td>
                <td className="px-4 py-3">{label(row.reason_code)}</td>
                <td className="px-4 py-3 text-slate-600">{row.courier_remark}</td>
                <td className="px-4 py-3 tabular-nums">{row.attempt_no}</td>
                <td className="px-4 py-3 tabular-nums">₹{row.cod_amount}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  {new Date(row.attempted_at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Page>
  );
}
