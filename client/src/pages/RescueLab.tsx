/**
 * @file Rescue Lab: dry-run a real failed delivery three ways at once, with the
 * agent's steps replayed one by one. Nothing here changes a real shipment.
 *
 * Connected to: route `/ops/lab` in `App`; uses `/api/ops/lab` and `labPresets`.
 */
import { useEffect, useState } from "react";
import { api } from "../api";
import { field, label, LANGUAGES, Page, StatusBadge } from "../components/ui";
import { useLive } from "../hooks";
import { FAILURE_NAMES, PRESETS, WRITE_RESULTS, type LabCase, type LabResult, type Scenario } from "../labPresets";

const BOX = "block text-xs font-medium text-slate-600";
const NODES = ["understand", "checkPincode", "decideNext", "act", "respond"];
const NODE_NAMES = ["Understand", "Pincode", "Decide", "Act", "Reply"];
const ACTIONS: Record<string, string> = { reattempt: "Re-attempt", address: "Address change", prepaid: "Prepaid", rto: "Return" };
const REASONS = ["CUSTOMER_NOT_REACHABLE", "ADDRESS_ISSUE", "FUTURE_DELIVERY_REQUESTED", "CUSTOMER_REFUSED", "COD_NOT_READY"];

/** The next seven days in India, as YYYY-MM-DD with a weekday label. */
function days() {
  return Array.from({ length: 7 }, (_, offset) => {
    const at = new Date(Date.now() + offset * 86_400_000);
    return {
      value: at.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
      name: at.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" }),
    };
  });
}

/** Three identical customers, three different TMS behaviours. */
const startingScenarios = (): Scenario[] =>
  (["none", "response_lost", "tms_down"] as const).map((failure) => ({ preset: 0, script: PRESETS[0]!.script, failure }));

export default function RescueLab() {
  const dates = days();
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<LabCase>();
  // Deliveries are not made on Sunday, so the lab does not start on one.
  const [today, setToday] = useState(() => dates.find((day) => !day.name.startsWith("Sunday"))!.value);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [serviceable, setServiceable] = useState(true);
  const [scenarios, setScenarios] = useState(startingScenarios);
  const [results, setResults] = useState<LabResult[]>();
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState("");

  const query = new URLSearchParams({ reasonCode: reason, search: search.trim().length > 6 ? search.trim() : "" }).toString();
  const { data: cases, error } = useLive(() => api<{ data: LabCase[] }>(`/lab/cases?${query}`), query);
  const current = picked ?? cases?.data[0];

  // Reveal one agent step at a time.
  const total = Math.max(0, ...(results ?? []).map((result) => result.turns.reduce((sum, turn) => sum + turn.steps.length, 0)));
  useEffect(() => {
    if (!results || tick >= total) return;
    const timer = setTimeout(() => setTick((now) => now + 1), 260);
    return () => clearTimeout(timer);
  }, [results, tick, total]);

  const change = (index: number, next: Partial<Scenario>) => {
    setScenarios((all) => all.map((scenario, i) => (i === index ? { ...scenario, ...next } : scenario)));
    setResults(undefined);
  };
  const pick = (next: LabCase) => {
    setPicked(next);
    setResults(undefined);
  };

  async function run() {
    if (!current) return;
    setRunning(true);
    setProblem("");
    try {
      const response = await api<{ data: LabResult[] }>("/lab/run", {
        awb: current.awb,
        today,
        blockedActions: blocked,
        pincodeServiceable: serviceable,
        scenarios: scenarios.map(({ script, failure }) => ({ failure, messages: script.split("\n").map((line) => line.trim()).filter(Boolean) })),
      });
      setTick(0);
      setResults(response.data);
    } catch (failure) {
      setProblem((failure as Error).message);
    }
    setRunning(false);
  }

  return (
    <Page title="Rescue Lab" subtitle="Try a real failed delivery three ways before anyone is contacted" error={error || problem}>
      <p className="mb-4 rounded-xl bg-slate-900 px-4 py-3 text-sm text-slate-200">
        <strong className="text-emerald-400">Simulation.</strong> The real agent runs against a pretend TMS. No shipment is changed,
        no customer is messaged and no AI model is called.
      </p>

      <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold">1. Pick a failed delivery</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <select value={reason} onChange={(e) => { setReason(e.target.value); setPicked(undefined); setResults(undefined); }} aria-label="Failure reason" className={field}>
            <option value="">Any reason</option>
            {REASONS.map((code) => <option key={code} value={code}>{label(code)}</option>)}
          </select>
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPicked(undefined); setResults(undefined); }} placeholder="Or type a shipment ID" aria-label="Shipment ID" className={field} />
          <select value={current?.awb ?? ""} onChange={(e) => pick(cases!.data.find((item) => item.awb === e.target.value)!)} aria-label="Shipment" className={`${field} min-w-64 flex-1`}>
            {cases?.data.map((item) => <option key={item.awb} value={item.awb}>{item.awb} · {item.brand} · {item.customer}, {item.city}</option>)}
          </select>
        </div>
        {current ? (
          <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {[
              ["Reason", label(current.reasonCode)],
              ["Courier said", current.courierRemark || "No remark"],
              ["Attempt", current.attemptNo],
              ["Payment", `${current.paymentMode}${current.codAmount ? ` ₹${current.codAmount}` : ""}`],
              ["Language", current.language ? (LANGUAGES[current.language] ?? current.language) : "Not set"],
              ["At stake if returned", "₹150 to ₹200"],
            ].map(([name, value]) => (
              <div key={name}><dt className="text-xs text-slate-500">{name}</dt><dd className="mt-1 font-medium">{value}</dd></div>
            ))}
          </dl>
        ) : <p className="mt-3 text-sm text-slate-500">No failed delivery matches.</p>}
      </section>

      <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold">2. Change the conditions</h2>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <label className="flex items-center gap-2">Pretend today is
            <select value={today} onChange={(e) => { setToday(e.target.value); setResults(undefined); }} className={field}>
              {dates.map((day) => <option key={day.value} value={day.value}>{day.name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={serviceable} onChange={(e) => { setServiceable(e.target.checked); setResults(undefined); }} />
            New pincode is served
          </label>
          <span className="text-slate-500">Allowed:</span>
          {Object.entries(ACTIONS).map(([action, name]) => (
            <label key={action} className="flex items-center gap-1.5">
              <input type="checkbox" checked={!blocked.includes(action)}
                onChange={() => { setBlocked((all) => (all.includes(action) ? all.filter((a) => a !== action) : [...all, action])); setResults(undefined); }} />
              {name}
            </label>
          ))}
        </div>
      </section>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">3. Script three futures</h2>
        <button onClick={run} disabled={running || !current || scenarios.some((s) => !s.script.trim())}
          className="rounded-lg bg-blue-700 px-6 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-40">
          {running ? "Running…" : results ? "Run again" : "Run simulation"}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {scenarios.map((scenario, index) => (
          <article key={index} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="space-y-2 border-b border-slate-100 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Future {"ABC"[index]}</p>
              <label className={BOX}>
                1. Customer type
                <select value={scenario.preset} className={`${field} mt-1 w-full`}
                  onChange={(e) => change(index, { preset: Number(e.target.value), script: PRESETS[Number(e.target.value)]!.script })}>
                  {PRESETS.map((preset, i) => <option key={preset.name} value={i}>{preset.name}</option>)}
                </select>
              </label>
              <label className={BOX}>
                2. Customer replies <span className="font-normal text-slate-400">(one per line)</span>
                <textarea value={scenario.script} onChange={(e) => change(index, { script: e.target.value })} rows={3}
                  className={`${field} mt-1 w-full resize-y`} />
              </label>
              <label className={BOX}>
                3. TMS behaviour
                <select value={scenario.failure} onChange={(e) => change(index, { failure: e.target.value as Scenario["failure"] })}
                  className={`${field} mt-1 w-full ${scenario.failure === "none" ? "" : "border-rose-300 bg-rose-50 text-rose-800"}`}>
                  {Object.entries(FAILURE_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
              </label>
            </div>
            {results?.[index] && <Future result={results[index]!} shown={tick} />}
          </article>
        ))}
      </div>
    </Page>
  );
}

/** One scenario's replay: the graph lights up, then the chat and writes appear. */
function Future({ result, shown }: { result: LabResult; shown: number }) {
  let used = 0;
  const visible = result.turns.flatMap((turn) => {
    const from = used;
    used += turn.steps.length;
    return shown > from ? [{ ...turn, done: shown >= used, reached: turn.steps.slice(0, shown - from) }] : [];
  });
  const finished = shown >= used;
  const active = visible.at(-1);
  const ran = active?.reached.map((step) => step.node) ?? [];

  return (
    <div className="space-y-3 p-3">
      <ol className="flex gap-1 rounded-lg bg-slate-900 p-2" aria-label="Agent steps">
        {NODES.map((node, i) => (
          <li key={node} className={`flex-1 rounded px-1 py-1.5 text-center text-[10px] font-medium transition-all duration-200 ${
            ran.at(-1) === node && !finished ? "scale-110 bg-emerald-400 text-slate-900"
              : ran.includes(node) ? "bg-emerald-900 text-emerald-200" : "bg-slate-800 text-slate-500"}`}>
            {NODE_NAMES[i]}
          </li>
        ))}
      </ol>

      <Bubble from="agent" line={result.opening} />
      {visible.map((turn, i) => (
        <div key={i} className="space-y-2">
          <Bubble from="customer" line={turn.customer} />
          <ul className="border-l-2 border-emerald-200 pl-2 text-[11px] text-slate-500">
            {turn.reached.map((step, j) => (
              <li key={j}><span className="font-semibold text-slate-700">{NODE_NAMES[NODES.indexOf(step.node)]}:</span> {step.detail}</li>
            ))}
          </ul>
          {turn.done && turn.writes.map((write, j) => (
            <p key={j} className={`rounded-lg px-2 py-1.5 text-xs font-medium ring-1 ring-inset ${
              write.result === "saved" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-rose-200"}`}>
              TMS write “{write.operation}”: {WRITE_RESULTS[write.result]}
              <span className="block break-all font-normal opacity-70">Key {write.idempotencyKey.slice(0, 16)}…{write.idempotencyKey.slice(-2)}</span>
            </p>
          ))}
          {turn.done && turn.replies.map((reply, j) => <Bubble key={j} from="agent" line={reply} />)}
        </div>
      ))}

      {finished && (
        <div className="rounded-lg border-2 border-slate-900 p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">Result</span>
            <StatusBadge status={result.status} />
          </div>
          <dl className="mt-2 space-y-1 text-xs">
            {[
              ["Recorded outcome", result.outcome ? label(result.outcome) : "None"],
              ["Writes attempted", result.turns.reduce((sum, turn) => sum + turn.writes.length, 0)],
              ["Shipment status", result.shipment.status],
              ["Next attempt", result.shipment.nextAttempt ?? "None booked"],
              ["Payment", result.shipment.paymentMode],
              ["Address", result.shipment.address],
              ["Opted out", result.shipment.optedOut ? "Yes" : "No"],
            ].map(([name, value]) => (
              <div key={name} className="flex justify-between gap-3"><dt className="text-slate-500">{name}</dt><dd className="text-right font-medium">{value}</dd></div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

function Bubble({ from, line }: { from: "agent" | "customer"; line: { text: string; english?: string } }) {
  return (
    <div className={`w-fit max-w-[92%] rounded-lg px-2.5 py-1.5 text-xs ${from === "agent" ? "bg-emerald-50" : "ml-auto bg-slate-100"}`}>
      <p className="whitespace-pre-wrap break-words">{line.text}</p>
      {from === "agent" && line.english && line.english !== line.text && (
        <p className="mt-1 border-t border-emerald-200 pt-1 text-[11px] text-slate-500">{line.english}</p>
      )}
    </div>
  );
}
