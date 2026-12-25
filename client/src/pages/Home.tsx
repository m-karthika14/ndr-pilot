/**
 * @file Landing page with the two entry points: try the chat as a customer, or
 * open the operations console.
 *
 * Connected to: route `/` in `App`; the demo button calls `POST /api/demo/conversations`.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { publicApi } from "../api";
import { label } from "../components/ui";

const REASONS = ["CUSTOMER_NOT_REACHABLE", "ADDRESS_ISSUE", "FUTURE_DELIVERY_REQUESTED", "CUSTOMER_REFUSED", "COD_NOT_READY"];

export default function Home() {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function startChat() {
    setBusy(true);
    setError("");
    try {
      const { token } = await publicApi<{ token: string }>("/demo/conversations", { reasonCode: reason || undefined });
      navigate(`/chat/${token}`);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mt-10 text-3xl font-semibold">NDR Pilot</h1>
      <p className="mt-2 text-slate-600">
        A delivery failed. We chat with the customer in their language, fix the problem and update the courier system.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Customer chat demo</h2>
          <p className="mt-1 text-sm text-slate-600">Play the customer for a real shipment in the sandbox.</p>
          <select aria-label="Failure reason" value={reason} onChange={(e) => setReason(e.target.value)}
            className="mt-3 w-full rounded border border-slate-300 bg-white p-2 text-sm">
            <option value="">Any failure reason</option>
            {REASONS.map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </select>
          <button onClick={startChat} disabled={busy} className="mt-3 w-full rounded bg-emerald-600 p-2 font-medium text-white disabled:opacity-50">
            {busy ? "Opening chat…" : "Start chat"}
          </button>
          {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
        </section>
        <section className="flex flex-col rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Operations dashboard</h2>
          <p className="mt-1 grow text-sm text-slate-600">Live conversations, human takeover and rescue metrics.</p>
          <Link to="/ops" className="mt-3 rounded bg-indigo-600 p-2 text-center font-medium text-white">Open dashboard</Link>
        </section>
      </div>
      <p className="mt-6 text-xs text-slate-500">This is a web chat that looks like a messaging app. It is not connected to WhatsApp.</p>
    </main>
  );
}
