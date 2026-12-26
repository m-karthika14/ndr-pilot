/**
 * @file Per-brand tone, allowed actions, languages and voice calls. Brands are
 * listed on the left; the chosen one is edited on the right, with a preview of
 * how the opening message greets the customer.
 *
 * Connected to: route `/ops/brands` in `App`; reads and saves `/api/ops/brands`.
 */
import { useEffect, useState } from "react";
import { api } from "../api";
import { LANGUAGES, Page, Switch } from "../components/ui";

interface Brand {
  brand: string;
  tone: "friendly" | "formal";
  allowedActions: string[];
  languages: string[];
  voiceEnabled: boolean;
}

const ACTIONS: [string, string, string][] = [
  ["reattempt", "New delivery slot", "Book another attempt, up to 3 days ahead"],
  ["address", "Address change", "Correct the address after a pincode check"],
  ["prepaid", "Switch to prepaid", "Send a payment link instead of cash"],
  ["rto", "Return to origin", "Send the parcel back when the customer confirms"],
];

/** Mirrors the greetings in the server's reply templates. */
const GREETING = { friendly: "Hi Asha", formal: "Dear Asha" };

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
const same = (a: Brand, b: Brand) =>
  a.tone === b.tone && a.voiceEnabled === b.voiceEnabled &&
  [...a.allowedActions].sort().join() === [...b.allowedActions].sort().join() &&
  [...a.languages].sort().join() === [...b.languages].sort().join();

const PANEL = "rounded-2xl border border-slate-200 bg-white shadow-sm";

export default function Brands() {
  const [saved, setSaved] = useState<Brand[]>([]);
  const [drafts, setDrafts] = useState<Brand[]>([]);
  const [selected, setSelected] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ data: Brand[] }>("/brands")
      .then(({ data }) => {
        setSaved(data);
        setDrafts(data);
      })
      .catch((failure: Error) => setError(failure.message));
  }, []);

  const brand = drafts[selected];
  const original = saved[selected];
  const changed = !!brand && !!original && !same(brand, original);

  const change = (patch: Partial<Brand>) => {
    setDrafts((all) => all.map((item, i) => (i === selected ? { ...item, ...patch } : item)));
    setMessage("");
  };

  async function save() {
    if (!brand) return;
    try {
      await api("/brands", brand);
      setSaved((all) => all.map((item) => (item.brand === brand.brand ? brand : item)));
      setMessage("Saved. It applies from the next message.");
    } catch (failure) {
      setMessage((failure as Error).message);
    }
  }

  return (
    <Page title="Brand settings" subtitle="What the agent may say and do for each brand. Customers can always opt out." error={error}>
      {!brand ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[17rem_1fr]">
          <nav aria-label="Brands" className={`${PANEL} flex animate-rise flex-col p-2`}>
            {drafts.map((item, i) => (
              <button key={item.brand} onClick={() => { setSelected(i); setMessage(""); }} aria-current={i === selected}
                className={`flex w-full flex-1 items-center gap-3 rounded-xl p-2 text-left transition ${i === selected ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}>
                <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold ${i === selected ? "bg-white text-slate-900" : "bg-blue-50 text-blue-800"}`}>
                  {item.brand[0]!.toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.brand}</span>
                  <span className={`block truncate text-xs ${i === selected ? "text-slate-300" : "text-slate-500"}`}>
                    {item.tone === "formal" ? "Formal" : "Friendly"} · {item.allowedActions.length} of {ACTIONS.length} actions
                  </span>
                </span>
                {saved[i] && !same(item, saved[i]!) && <span title="Unsaved changes" className="size-2 shrink-0 rounded-full bg-amber-400" />}
              </button>
            ))}
          </nav>

          <div key={brand.brand} className="min-w-0 animate-rise space-y-4">
            <section className={`${PANEL} p-5`}>
              <h2 className="text-sm font-semibold">Tone of voice</h2>
              <p className="text-xs text-slate-500">Used in the opening message of new conversations</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {(["friendly", "formal"] as const).map((tone) => (
                  <button key={tone} onClick={() => change({ tone })} aria-pressed={brand.tone === tone}
                    className={`rounded-xl border-2 p-3 text-left transition hover:-translate-y-0.5 ${brand.tone === tone ? "border-blue-700 bg-blue-50" : "border-slate-200"}`}>
                    <span className="text-sm font-semibold">{tone === "formal" ? "Formal" : "Friendly"}</span>
                    <span className="mt-2 block w-fit rounded-lg bg-emerald-100 px-3 py-2 text-xs">
                      {GREETING[tone]}, this is delivery support for your {brand.brand} order.
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className={`${PANEL} p-5`}>
              <h2 className="text-sm font-semibold">What the agent may do</h2>
              <p className="text-xs text-slate-500">Anything switched off is never offered or written to the TMS</p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {ACTIONS.map(([action, name, detail]) => (
                  <li key={action} className="rounded-xl border border-slate-200 p-3">
                    <Switch on={brand.allowedActions.includes(action)} name={name} onChange={() => change({ allowedActions: toggle(brand.allowedActions, action) })} />
                    <p className="mt-1 pl-11 text-xs text-slate-500">{detail}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className={`${PANEL} grid gap-5 p-5 md:grid-cols-2`}>
              <div>
                <h2 className="text-sm font-semibold">Languages</h2>
                <p className="text-xs text-slate-500">Choose at least one</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(LANGUAGES).map(([code, name]) => {
                    const on = brand.languages.includes(code);
                    return (
                      <button key={code} onClick={() => change({ languages: toggle(brand.languages, code) })} aria-pressed={on}
                        className={`rounded-full px-3 py-1.5 text-sm ring-1 ring-inset transition ${on ? "bg-blue-700 text-white ring-blue-700" : "text-slate-500 ring-slate-300 hover:bg-slate-100"}`}>
                        {on && <span aria-hidden>✓ </span>}{name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="md:border-l md:border-slate-100 md:pl-5">
                <h2 className="text-sm font-semibold">Voice call</h2>
                <p className="text-xs text-slate-500">When the customer does not reply</p>
                <div className="mt-3">
                  <Switch on={brand.voiceEnabled} name="Offer a voice call" onChange={() => change({ voiceEnabled: !brand.voiceEnabled })} />
                </div>
              </div>
            </section>

            <div className={`${PANEL} sticky bottom-4 flex flex-wrap items-center gap-3 p-3`}>
              <p role="status" className="mr-auto pl-2 text-sm text-slate-600">{message || (changed ? "You have unsaved changes." : "No changes.")}</p>
              <button onClick={() => change(original!)} disabled={!changed} className="rounded-lg border border-slate-300 px-4 py-1.5 text-sm font-medium disabled:opacity-40">
                Undo
              </button>
              <button onClick={save} disabled={!changed} className="rounded-lg bg-blue-700 px-5 py-1.5 text-sm font-semibold text-white disabled:opacity-40">
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
