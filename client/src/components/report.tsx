/**
 * @file Building blocks of the dashboard report: counting numbers, the recovery
 * ring, the journey of a parcel, numbered sections and the target scorecard.
 *
 * Connected to: used by `pages/Dashboard`; motions are defined in `index.css`.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Counts from the previous value to the new one, so live updates are noticeable. */
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(value);
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - began) / 900, 1);
      setShown(start + (value - start) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // A hidden tab gets no frames, so make sure the true number still lands.
    const settle = window.setTimeout(() => setShown(value), 1000);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, [value]);

  return <>{shown.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

/** A single share of a whole, drawn as an arc that sweeps into place. */
export function Ring({ percent, caption }: { percent: number; caption: string }) {
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => setDrawn(percent), 80);
    return () => window.clearTimeout(timer);
  }, [percent]);
  const radius = 70;
  const length = 2 * Math.PI * radius;

  return (
    <div className="relative size-44 shrink-0" role="img" aria-label={`${percent}% ${caption}`}>
      <svg viewBox="0 0 160 160" className="size-full -rotate-90">
        <circle cx="80" cy="80" r={radius} fill="none" strokeWidth="12" className="stroke-white/10" />
        <circle cx="80" cy="80" r={radius} fill="none" strokeWidth="12" strokeLinecap="round" stroke="#3987e5"
          strokeDasharray={length} strokeDashoffset={length * (1 - Math.min(drawn, 100) / 100)}
          className="transition-[stroke-dashoffset] duration-[1400ms] ease-out" />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="text-4xl font-semibold text-white"><CountUp value={percent} decimals={percent % 1 ? 1 : 0} />%</p>
        <p className="text-xs text-slate-300">{caption}</p>
      </div>
    </div>
  );
}

/** The path from a failed delivery to a rescue, with the share kept at each step. */
export function Journey({ steps }: { steps: { name: string; value: number; note: string }[] }) {
  return (
    <ol className="flex flex-col gap-2 lg:flex-row lg:items-center">
      {steps.map((step, i) => {
        const before = steps[i - 1]?.value;
        return (
          <li key={step.name} className="flex flex-1 flex-col gap-2 lg:flex-row lg:items-center">
            {i > 0 && (
              <div className="flex flex-col items-center lg:w-16">
                <span className="text-[11px] font-medium text-slate-500">{before ? `${Math.round((step.value / before) * 100)}%` : "—"}</span>
                <span aria-hidden className="hidden h-0.5 w-full animate-flow bg-[linear-gradient(90deg,#2a78d6_50%,transparent_50%)] bg-[length:16px_2px] lg:block" />
              </div>
            )}
            <div style={{ animationDelay: `${i * 140}ms` }}
              className="flex-1 animate-rise rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{step.name}</p>
              <p className="mt-1 text-3xl font-semibold"><CountUp value={step.value} /></p>
              <p className="mt-1 text-xs text-slate-500">{step.note}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** A numbered chapter of the report. */
export function Section({ number, title, note, delay = 0, children }: { number: string; title: string; note?: string; delay?: number; children: ReactNode }) {
  return (
    <section className="mt-10 animate-rise print:break-inside-avoid" style={{ animationDelay: `${delay}ms` }}>
      <header className="mb-4 flex items-baseline gap-3 border-b border-slate-200 pb-2">
        <span className="text-xs font-semibold text-blue-700">{number}</span>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {note && <p className="ml-auto text-xs text-slate-500">{note}</p>}
      </header>
      {children}
    </section>
  );
}

export type Verdict = "met" | "missed" | "unknown";

const VERDICT: Record<Verdict, [string, string, string]> = {
  met: ["✓", "On target", "bg-emerald-50 text-emerald-800 ring-emerald-200"],
  missed: ["!", "Off target", "bg-rose-50 text-rose-800 ring-rose-200"],
  unknown: ["…", "Not measurable yet", "bg-slate-100 text-slate-600 ring-slate-200"],
};

/** One of the client's targets against what we can actually measure. */
export function Target({ name, goal, actual, verdict, note }: { name: string; goal: string; actual: string; verdict: Verdict; note: string }) {
  const [icon, words, style] = VERDICT[verdict];
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{name}</p>
      <p className="mt-2 text-2xl font-semibold">{actual}</p>
      <p className="text-xs text-slate-500">Target: {goal}</p>
      <p className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}>
        <span aria-hidden>{icon}</span>{words}
      </p>
      <p className="mt-2 text-xs text-slate-500">{note}</p>
    </li>
  );
}
