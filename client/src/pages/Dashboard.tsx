/**
 * @file The recovery report: a live, printable summary of failed deliveries,
 * what the agent recovered, how that compares with the client's targets and
 * where the team is needed. Every figure comes from the metrics API.
 *
 * Connected to: route `/ops` in `App`; uses `api`, `useLive`, `components/Explorer`
 * and `components/report`.
 */
import { Link } from "react-router-dom";
import { api } from "../api";
import Explorer from "../components/Explorer";
import { CountUp, Journey, Ring, Section, Target } from "../components/report";
import { Card, label } from "../components/ui";
import { useLive } from "../hooks";
import type { Metrics } from "../types";

/** The client brief's figures. */
const RETURN_COST = { low: 150, high: 200 };
const TARGET_MINUTES = 120;
const TARGET_COST_INR = 10;

const duration = (minutes: number | null) => (minutes === null ? "—" : minutes < 1 ? "< 1 min" : `${minutes} min`);

const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;

export default function Dashboard() {
  const { data: m, error } = useLive(() => api<Metrics>("/metrics"), "dashboard");

  if (!m) {
    return <p role={error ? "alert" : "status"} className="p-8 text-sm text-slate-500">{error || "Preparing the report…"}</p>;
  }

  const attention = [
    ["Waiting for your team", m.handoffs, "/ops/attention"],
    ["Returns confirmed", m.returns, "/ops/conversations"],
    ["Opted out", m.optOuts, "/ops/conversations"],
    ["TMS writes that failed", m.failedWrites, "/ops/attention"],
  ] as const;

  return (
    <div className="mx-auto max-w-7xl p-5 lg:p-8">
      {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

      <header className="relative animate-rise overflow-hidden rounded-2xl bg-slate-900 p-6 text-white lg:p-8">
        <div aria-hidden className="absolute -right-10 -top-24 size-80 animate-drift rounded-full bg-blue-500/20 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 left-1/3 size-72 animate-drift rounded-full bg-emerald-400/10 blur-3xl [animation-delay:-7s]" />
        <div className="relative flex flex-wrap items-center justify-between gap-8">
          <div className="min-w-0 max-w-2xl flex-1">
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-slate-300">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70 print:hidden" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              Live report · {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
            </p>
            <h1 className="mt-3 text-3xl font-semibold leading-tight lg:text-4xl">
              <CountUp value={m.rescued} /> {m.rescued === 1 ? "parcel" : "parcels"} rescued from return
            </h1>
            <p className="mt-3 text-sm text-slate-300">
              The agent contacted {m.contacted.toLocaleString("en-IN")} customers, {m.responded.toLocaleString("en-IN")} replied, and{" "}
              {m.rescued.toLocaleString("en-IN")} have a change verified in the TMS.
            </p>
            <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
              <div>
                <dt className="text-xs text-slate-400">Return cost these can avoid, if delivered</dt>
                <dd className="mt-1 text-xl font-semibold">{rupees(m.rescued * RETURN_COST.low)} – {rupees(m.rescued * RETURN_COST.high)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Median time to resolve</dt>
                <dd className="mt-1 text-xl font-semibold">{duration(m.medianMinutesToResolve)}</dd>
              </div>
            </dl>
            <button onClick={() => window.print()} className="mt-6 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:-translate-y-0.5 hover:shadow-lg print:hidden">
              Save as PDF
            </button>
          </div>
          <Ring percent={m.rescuedPercent} caption="of contacted" />
        </div>
      </header>

      <Section number="01" title="From failed delivery to rescue" note="Share carried over from the step before" delay={120}>
        <Journey steps={[
          { name: "Failed deliveries", value: m.ndrEvents, note: "Reported by the TMS" },
          { name: "Contacted", value: m.contacted, note: "Sent an opening message" },
          { name: "Replied", value: m.responded, note: `${m.pending} still awaiting a reply` },
          { name: "Rescued", value: m.rescued, note: `${m.resolved} conversations resolved` },
        ]} />
      </Section>

      <Section number="02" title="Performance scorecard" delay={200}>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Target name="Median time to resolve" goal="under 2 hours" actual={duration(m.medianMinutesToResolve)}
            verdict={m.medianMinutesToResolve === null ? "unknown" : m.medianMinutesToResolve < TARGET_MINUTES ? "met" : "missed"}
            note="From first message to confirmed change." />
          <Target name="Cost per rescue" goal={`${rupees(TARGET_COST_INR)} or less`} actual={m.cost.perRescueInr === null ? "—" : `₹${m.cost.perRescueInr}`}
            verdict={m.cost.perRescueInr === null ? "unknown" : m.cost.perRescueInr <= TARGET_COST_INR ? "met" : "missed"}
            note={`LLM ₹${m.cost.llmInr} (${m.cost.llmCalls} calls) + hosting ₹${m.cost.hostingInr} = ₹${m.cost.totalInr}, over ${m.rescued} rescued. Assumes ₹${m.cost.assumptions.usdToInr} per US dollar and ₹${m.cost.assumptions.hostingInrPerMonth} a month hosting.`} />
          <Target name="Re-attempt success" goal="above 70%" actual="—" verdict="unknown"
            note="Needs the courier's delivery results." />
          <Target name="Return rate on pilot brands" goal="below 24% (from 31%)" actual="—" verdict="unknown"
            note="Needs a few weeks of live delivery results." />
        </ul>
      </Section>

      <Section number="03" title="Where your team is needed" delay={260}>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {attention.map(([name, value, to]) => (
            <li key={name}>
              <Link to={to} className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-md">
                <span>
                  <span className="block text-sm text-slate-600">{name}</span>
                  <span className="mt-1 block text-2xl font-semibold"><CountUp value={value} /></span>
                </span>
                <span aria-hidden className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-700 print:hidden">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section number="04" title="Why deliveries failed" note="All failures reported by the TMS" delay={300}>
        <Card>
          <ul className="grid gap-3 sm:grid-cols-5">
            {m.eventsByReason.map((reason) => (
              <li key={reason.key}>
                <p className="text-2xl font-semibold"><CountUp value={reason.total} /></p>
                <p className="mt-1 text-xs text-slate-600">{label(reason.key)}</p>
                <span aria-hidden className="mt-2 block h-1.5 rounded bg-slate-100">
                  <span className="block h-full origin-left animate-grow-x rounded bg-[#2a78d6]" style={{ width: `${(reason.total / (m.ndrEvents || 1)) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      <Explorer />
    </div>
  );
}
