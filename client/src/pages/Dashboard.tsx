/**
 * @file Live overview: headline numbers and charts. Every figure comes from the
 * metrics API.
 *
 * Connected to: route `/ops` in `App`; uses `api`, `useLive`, `components/charts`.
 */
import { api } from "../api";
import { BarList, Columns, type Bar } from "../components/charts";
import { Card, label, LANGUAGES, Page, Stat } from "../components/ui";
import { useLive } from "../hooks";
import type { Group, Metrics } from "../types";

const bars = (groups: Group[], name: (key: string) => string = label): Bar[] =>
  groups.map((group) => ({
    name: name(group.key),
    value: group.total,
    hint: group.rescued === undefined ? undefined : `${group.rescued} rescued`,
  }));

const day = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString([], { day: "numeric", month: "short" });

const duration = (minutes: number | null) => (minutes === null ? "—" : minutes < 1 ? "< 1 min" : `${minutes} min`);

export default function Dashboard() {
  const { data: m, error } = useLive(() => api<Metrics>("/metrics"), "dashboard");

  return (
    <Page title="Dashboard" subtitle="Live view of failed deliveries and what the agent has recovered" error={error}>
      {!m ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat name="Contacted" value={m.contacted} note={`of ${m.ndrEvents.toLocaleString()} failed deliveries`} />
            <Stat name="Resolved" value={m.resolved} note={`${m.pending} awaiting a reply`} />
            <Stat name="Rescued" value={`${m.rescuedPercent}%`} note={`${m.rescued} verified in the TMS`} />
            <Stat name="Median time to resolve" value={duration(m.medianMinutesToResolve)} note="From first message" />
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-4">
            {([["Needs a human", m.handoffs], ["Returns", m.returns], ["Opt-outs", m.optOuts], ["Failed writes", m.failedWrites]] as const).map(([name, value]) => (
              <div key={name} className="flex items-center justify-between bg-white px-4 py-3">
                <dt className="text-sm text-slate-600">{name}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card title="Recovery funnel" note="Conversations reaching each step">
              <BarList bars={[
                { name: "Contacted", value: m.contacted },
                { name: "Customer replied", value: m.responded },
                { name: "Resolved", value: m.resolved },
                { name: "Rescued", value: m.rescued },
              ]} />
            </Card>
            <Card title="Conversations per day" note="Days in IST">
              <div className="pb-6"><Columns bars={bars(m.byDay, day)} /></div>
            </Card>
            <Card title="Failed deliveries by reason" note="All delivery failures from the TMS">
              <BarList bars={bars(m.eventsByReason)} />
            </Card>
            <Card title="Conversations by status" note="Hover a bar to see rescues">
              <BarList bars={bars(m.byStatus)} />
            </Card>
            <Card title="Conversations by brand" note="Hover a bar to see rescues">
              <BarList bars={bars(m.byBrand, (key) => key)} />
            </Card>
            <Card title="Conversations by language" note="Hover a bar to see rescues">
              <BarList bars={bars(m.byLanguage, (key) => LANGUAGES[key] ?? key)} />
            </Card>
          </div>
        </>
      )}
    </Page>
  );
}
