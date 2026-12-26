/**
 * @file Landing page: what the product does, an example chat, and the two entry
 * points (try the chat as a customer, or open the operations console).
 *
 * Connected to: route `/` in `App`; the demo button calls `POST /api/demo/conversations`;
 * motions are defined in `index.css`.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { publicApi } from "../api";
import { LANGUAGES, label } from "../components/ui";

const REASONS = ["CUSTOMER_NOT_REACHABLE", "ADDRESS_ISSUE", "FUTURE_DELIVERY_REQUESTED", "CUSTOMER_REFUSED", "COD_NOT_READY"];

/** An illustration only; the real agent writes from templates on the server. */
const EXAMPLE = [
  { mine: false, text: "Hi Priya, we could not deliver your parcel today. Which day should we try again?" },
  { mine: true, text: "kal shaam ko" },
  { mine: false, text: "Kal, shaam ko bhej doon? (haan/nahi)" },
  { mine: true, text: "haan" },
  { mine: false, text: "Ho gaya. Kal shaam ko delivery aayegi." },
];

const STEPS = [
  ["A delivery fails", "The failed attempt is picked up from the courier system."],
  ["We chat", "The customer picks a new time, fixes the address or pays online."],
  ["It is written back", "The courier system is updated, and marked done only once confirmed."],
];

const CONSOLE_FEATURES = ["Live conversations", "Human takeover", "Rescue metrics", "Rescue Lab dry runs", "Brand rules"];

function ExampleChat() {
  return (
    <figure className="w-full max-w-sm justify-self-center lg:justify-self-end">
      <div className="overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl ring-1 ring-white/10">
        <div className="flex items-center gap-3 bg-emerald-700 px-4 py-3 text-white">
          <span aria-hidden className="grid size-9 place-content-center rounded-full bg-white/20 text-sm font-semibold">D</span>
          <div>
            <p className="text-sm font-semibold">Delivery support</p>
            <p className="text-xs text-emerald-100">Online</p>
          </div>
        </div>
        <ol className="space-y-2 bg-[#efeae2] p-4">
          {EXAMPLE.map((message, i) => (
            <li key={i} style={{ animationDelay: `${400 + i * 650}ms` }}
              className={`w-fit max-w-[85%] animate-rise rounded-2xl px-3 py-2 text-sm shadow-sm ${message.mine ? "ml-auto rounded-br-sm bg-[#d9fdd3]" : "rounded-bl-sm bg-white"}`}>
              {message.text}
            </li>
          ))}
        </ol>
      </div>
      <figcaption className="mt-3 text-center text-xs text-slate-400">Example chat</figcaption>
    </figure>
  );
}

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
    <div className="min-h-screen bg-slate-50">
      <header className="relative overflow-hidden bg-slate-900 text-white">
        <div aria-hidden className="absolute -right-20 -top-32 size-[28rem] animate-drift rounded-full bg-blue-500/20 blur-3xl" />
        <div aria-hidden className="absolute -bottom-40 left-1/4 size-96 animate-drift rounded-full bg-emerald-400/10 blur-3xl [animation-delay:-7s]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-6 pb-24 pt-10 lg:grid-cols-[1.15fr_1fr] lg:pt-16">
          <div className="animate-rise">
            <p className="text-sm font-semibold tracking-wide text-blue-300">NDR Pilot</p>
            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight lg:text-5xl">
              Save the failed delivery <span className="text-emerald-400">before it turns back.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-300">
              We chat with the customer in their language, fix the problem and update the courier system.
            </p>
            <ul aria-label="Languages" className="mt-6 flex flex-wrap gap-2">
              {Object.values(LANGUAGES).map((language) => (
                <li key={language} className="rounded-full bg-white/10 px-3 py-1 text-sm text-slate-200 ring-1 ring-inset ring-white/15">{language}</li>
              ))}
            </ul>
          </div>
          <ExampleChat />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-12">
        <div className="relative -mt-12 grid gap-5 md:grid-cols-2">
          <section className="flex animate-rise flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">For the customer</p>
            <h2 className="mt-1 text-xl font-semibold">Try the chat</h2>
            <p className="mt-1 grow text-sm text-slate-600">Play the customer for a real shipment in the sandbox.</p>
            <label className="mt-4 block text-xs font-medium text-slate-500">
              Why the delivery failed
              <select value={reason} onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900">
                <option value="">Any failure reason</option>
                {REASONS.map((value) => <option key={value} value={value}>{label(value)}</option>)}
              </select>
            </label>
            <button onClick={startChat} disabled={busy}
              className="mt-3 w-full rounded-lg bg-emerald-600 p-2.5 font-semibold text-white transition hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-md disabled:translate-y-0 disabled:opacity-50">
              {busy ? "Opening chat…" : "Start chat"}
            </button>
            {error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}
          </section>

          <section className="flex animate-rise flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-lg [animation-delay:120ms]">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">For the operations team</p>
            <h2 className="mt-1 text-xl font-semibold">Operations console</h2>
            <p className="mt-1 text-sm text-slate-600">See every conversation and step in when a person is needed.</p>
            <ul className="mb-4 mt-4 flex grow flex-wrap content-start gap-2">
              {CONSOLE_FEATURES.map((feature) => (
                <li key={feature} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">{feature}</li>
              ))}
            </ul>
            <Link to="/ops" className="rounded-lg bg-slate-900 p-2.5 text-center font-semibold text-white transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md">
              Open dashboard
            </Link>
          </section>
        </div>

        <ol className="mt-12 grid gap-5 md:grid-cols-3">
          {STEPS.map(([title, note], i) => (
            <li key={title} style={{ animationDelay: `${200 + i * 140}ms` }} className="animate-rise border-t-2 border-slate-200 pt-4">
              <span className="text-xs font-semibold text-blue-700">0{i + 1}</span>
              <h3 className="mt-1 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{note}</p>
            </li>
          ))}
        </ol>

      </main>
    </div>
  );
}
