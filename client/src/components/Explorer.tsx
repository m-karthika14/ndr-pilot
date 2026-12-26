/**
 * @file The interactive part of the report. Clicking a bar filters every other
 * chart, and a switch changes what is measured.
 *
 * Connected to: used by `pages/Dashboard`; reads `/api/ops/explore` and draws
 * with `components/charts`.
 */
import { useState } from "react";
import { api } from "../api";
import { useLive } from "../hooks";
import type { Group } from "../types";
import { BarList, Columns, type Bar } from "./charts";
import { Section } from "./report";
import { Card, label, LANGUAGES } from "./ui";

type Dimension = "status" | "reasonCode" | "brand" | "language" | "day";

interface Explored {
  total: number;
  rescued: number;
  byDay: Group[];
  byReason: Group[];
  byStatus: Group[];
  byBrand: Group[];
  byLanguage: Group[];
}

const MEASURES = { total: "Conversations", rescued: "Rescued", rate: "Rescue rate" };
type Measure = keyof typeof MEASURES;

const measure = (group: Group | undefined, by: Measure): number => {
  if (!group) return 0;
  if (by === "total") return group.total;
  if (by === "rescued") return group.rescued ?? 0;
  return Math.round(((group.rescued ?? 0) / group.total) * 100);
};

const dayName = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** The last seven days in India, oldest first, so quiet days show as gaps. */
const lastWeek = () =>
  Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));

const NAMES: Record<Dimension, (key: string) => string> = {
  status: label,
  reasonCode: label,
  brand: (key) => key,
  language: (key) => LANGUAGES[key] ?? key,
  day: dayName,
};

export default function Explorer() {
  const [filters, setFilters] = useState<Partial<Record<Dimension, string>>>({});
  const [by, setBy] = useState<Measure>("total");
  const query = new URLSearchParams(filters).toString();
  const { data, error } = useLive(() => api<Explored>(`/explore?${query}`), query);

  const toggle = (dimension: Dimension) => (key: string) =>
    setFilters((now) => {
      const next = { ...now };
      if (next[dimension] === key) delete next[dimension];
      else next[dimension] = key;
      return next;
    });

  const bar = (dimension: Dimension, key: string, group?: Group): Bar => ({
    key,
    name: NAMES[dimension](key),
    value: measure(group, by),
    hint: `${group?.total ?? 0} conversations, ${group?.rescued ?? 0} rescued`,
  });

  const chart = (dimension: Dimension, groups: Group[]) => ({
    bars: groups.map((group) => bar(dimension, group.key, group)),
    selected: filters[dimension],
    onPick: toggle(dimension),
    unit: by === "rate" ? "%" : "",
  });

  const chosen = Object.entries(filters) as [Dimension, string][];

  return (
    <Section number="05" title="Explore the conversations" note="Click any bar to filter the others" delay={320}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="What to measure" className="flex rounded-lg border border-slate-300 bg-white p-0.5 print:hidden">
          {(Object.keys(MEASURES) as Measure[]).map((key) => (
            <button key={key} onClick={() => setBy(key)} aria-pressed={by === key}
              className={`rounded-md px-3 py-1.5 text-sm transition ${by === key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {MEASURES[key]}
            </button>
          ))}
        </div>
        {chosen.map(([dimension, value]) => (
          <button key={dimension} onClick={() => toggle(dimension)(value)}
            className="animate-rise rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800 ring-1 ring-inset ring-blue-200 hover:bg-blue-100">
            {NAMES[dimension](value)} <span aria-label="remove">✕</span>
          </button>
        ))}
        {chosen.length > 0 && <button onClick={() => setFilters({})} className="text-xs font-medium text-slate-500 underline">Clear all</button>}
        {data && (
          <p className="ml-auto text-sm text-slate-600" aria-live="polite">
            <strong className="text-slate-900">{data.total}</strong> conversations · <strong className="text-slate-900">{data.rescued}</strong> rescued
          </p>
        )}
      </div>
      {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Last seven days" note="Days in IST">
            <div className="pb-6">
              <Columns {...chart("day", [])} bars={lastWeek().map((key) => bar("day", key, data.byDay.find((group) => group.key === key)))} />
            </div>
          </Card>
          <Card title="By failure reason"><BarList {...chart("reasonCode", data.byReason)} /></Card>
          <Card title="By status"><BarList {...chart("status", data.byStatus)} /></Card>
          <Card title="By language"><BarList {...chart("language", data.byLanguage)} /></Card>
          <Card title="By brand" className="lg:col-span-2"><BarList {...chart("brand", data.byBrand)} /></Card>
        </div>
      )}
    </Section>
  );
}
