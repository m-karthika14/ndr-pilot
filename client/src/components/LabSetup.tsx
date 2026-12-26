/**
 * @file The top half of the Rescue Lab: choosing a failed delivery, shown as a
 * shipment ticket, and the conditions to simulate it under.
 *
 * Connected to: used by `pages/RescueLab`, which holds all the state.
 */
import type { LabCase } from "../labPresets";
import { field, label, LANGUAGES, Switch } from "./ui";

const REASONS = ["CUSTOMER_NOT_REACHABLE", "ADDRESS_ISSUE", "FUTURE_DELIVERY_REQUESTED", "CUSTOMER_REFUSED", "COD_NOT_READY"];
const ACTIONS: [string, string][] = [["reattempt", "Re-attempt"], ["address", "Address change"], ["prepaid", "Prepaid"], ["rto", "Return"]];
const PANEL = "mb-4 animate-rise overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";

const Heading = ({ step, title, note }: { step: number; title: string; note: string }) => (
  <div className="flex items-center gap-3">
    <span className="grid size-7 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">{step}</span>
    <div>
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="text-xs text-slate-500">{note}</p>
    </div>
  </div>
);

interface PickerProps {
  reason: string;
  search: string;
  cases?: LabCase[];
  current?: LabCase;
  onReason: (reason: string) => void;
  onSearch: (search: string) => void;
  onPick: (awb: string) => void;
}

export function CasePicker({ reason, search, cases, current, onReason, onSearch, onPick }: PickerProps) {
  return (
    <section className={PANEL}>
      <div className="p-5">
        <Heading step={1} title="Pick a failed delivery" note="Real events from the TMS" />
        <div className="mt-4 flex flex-wrap gap-2">
          {["", ...REASONS].map((code) => (
            <button key={code} onClick={() => onReason(code)} aria-pressed={reason === code}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
                reason === code ? "bg-slate-900 text-white ring-slate-900" : "text-slate-600 ring-slate-200 hover:bg-slate-100"}`}>
              {code ? label(code) : "Any reason"}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <select value={current?.awb ?? ""} onChange={(e) => onPick(e.target.value)} aria-label="Shipment" className={`${field} min-w-64 flex-1`}>
            {cases?.map((item) => <option key={item.awb} value={item.awb}>{item.awb} · {item.brand} · {item.customer}, {item.city}</option>)}
          </select>
          <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Find by shipment ID" aria-label="Shipment ID" className={field} />
        </div>
      </div>
      {current ? <Ticket key={current.awb} shipment={current} /> : <p className="border-t border-slate-100 p-5 text-sm text-slate-500">No failed delivery matches.</p>}
    </section>
  );
}

/** The chosen shipment, laid out like a courier's slip. */
function Ticket({ shipment }: { shipment: LabCase }) {
  const facts: [string, string | number][] = [
    ["Attempt", shipment.attemptNo],
    ["Payment", `${shipment.paymentMode}${shipment.codAmount ? ` ₹${shipment.codAmount}` : ""}`],
    ["Language", shipment.language ? (LANGUAGES[shipment.language] ?? shipment.language) : "Not set"],
  ];

  return (
    <div className="grid animate-rise border-t border-slate-100 md:grid-cols-[15rem_1fr_13rem]">
      <div className="bg-slate-900 p-5 text-white">
        <p className="text-xs uppercase tracking-widest text-slate-400">{shipment.brand}</p>
        <p className="mt-2 break-all font-mono text-lg font-semibold">{shipment.awb}</p>
        <p className="mt-3 text-sm">{shipment.customer}</p>
        <p className="text-xs text-slate-400">{shipment.city}</p>
      </div>
      <div className="p-5">
        <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 ring-1 ring-inset ring-rose-200">
          {label(shipment.reasonCode)}
        </span>
        <blockquote className="mt-3 border-l-2 border-slate-300 pl-3 text-sm italic text-slate-700">
          “{shipment.courierRemark || "No remark"}”
          <footer className="text-xs not-italic text-slate-500">Courier remark</footer>
        </blockquote>
        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-2 text-sm">
          {facts.map(([name, value]) => (
            <div key={name}><dt className="text-xs text-slate-500">{name}</dt><dd className="mt-0.5 font-semibold">{value}</dd></div>
          ))}
        </dl>
      </div>
      <div className="flex flex-col justify-center border-t border-dashed border-slate-300 bg-amber-50 p-5 md:border-l md:border-t-0">
        <p className="text-xs text-amber-900">At stake if returned</p>
        <p className="mt-1 text-2xl font-semibold text-amber-900">₹150–200</p>
      </div>
    </div>
  );
}

interface ConditionsProps {
  dates: { value: string; name: string }[];
  today: string;
  serviceable: boolean;
  blocked: string[];
  onDay: (day: string) => void;
  onServiceable: (on: boolean) => void;
  onToggle: (action: string) => void;
}

export function Conditions({ dates, today, serviceable, blocked, onDay, onServiceable, onToggle }: ConditionsProps) {
  return (
    <section className={`${PANEL} p-5`} style={{ animationDelay: "120ms" }}>
      <Heading step={2} title="Change the conditions" note="Test how the rules react" />

      <p className="mt-4 text-xs font-medium text-slate-600">Pretend today is</p>
      <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
        {dates.map((day) => {
          const [weekday, date] = day.name.split(", ");
          const chosen = today === day.value;
          return (
            <button key={day.value} onClick={() => onDay(day.value)} aria-pressed={chosen}
              className={`rounded-xl border px-2 py-2 text-center transition hover:-translate-y-0.5 ${
                chosen ? "border-blue-700 bg-blue-700 text-white shadow-md" : "border-slate-200 hover:border-blue-300"}`}>
              <span className={`block text-[11px] ${chosen ? "text-blue-100" : "text-slate-500"}`}>{weekday!.slice(0, 3)}</span>
              <span className="block text-sm font-semibold">{date}</span>
              {weekday === "Sunday" && <span className={`block text-[10px] ${chosen ? "text-blue-100" : "text-rose-700"}`}>No delivery</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="text-xs font-medium text-slate-600">The agent is allowed to</p>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            {ACTIONS.map(([action, name]) => <Switch key={action} on={!blocked.includes(action)} name={name} onChange={() => onToggle(action)} />)}
          </div>
        </div>
        <div className="lg:border-l lg:border-slate-100 lg:pl-6">
          <p className="text-xs font-medium text-slate-600">Address check</p>
          <div className="mt-2"><Switch on={serviceable} name="New pincode is served" onChange={() => onServiceable(!serviceable)} /></div>
        </div>
      </div>
    </section>
  );
}
