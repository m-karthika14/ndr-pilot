/**
 * @file Two chart forms built with plain elements: horizontal bars to compare
 * categories and columns to show change over days. Each chart shows one measure
 * in one colour, so no legend is needed; values are printed or shown on hover.
 *
 * Connected to: used by `pages/Dashboard`.
 */

export interface Bar {
  name: string;
  value: number;
  /** Extra text shown on hover. */
  hint?: string;
}

const Empty = () => <p className="py-6 text-center text-sm text-slate-500">No data yet.</p>;

export function BarList({ bars }: { bars: Bar[] }) {
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  if (!bars.length) return <Empty />;
  return (
    <ul className="space-y-2.5">
      {bars.map((bar) => (
        <li key={bar.name} title={`${bar.name}: ${bar.value}${bar.hint ? ` · ${bar.hint}` : ""}`}
          className="grid grid-cols-[minmax(0,11rem)_1fr_3rem] items-center gap-3 rounded text-sm hover:bg-slate-50">
          <span className="truncate text-slate-600">{bar.name}</span>
          <span className="h-4">
            <span className="block h-full rounded-r bg-[#2a78d6]" style={{ width: `${(bar.value / max) * 100}%`, minWidth: bar.value ? 2 : 0 }} />
          </span>
          <span className="text-right tabular-nums">{bar.value.toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}

export function Columns({ bars }: { bars: Bar[] }) {
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  if (!bars.length) return <Empty />;
  return (
    <ol className="flex h-44 items-end gap-2 border-b border-slate-200">
      {bars.map((bar) => (
        <li key={bar.name} title={`${bar.name}: ${bar.value}${bar.hint ? ` · ${bar.hint}` : ""}`}
          className="flex h-full max-w-20 flex-1 flex-col items-center justify-end">
          <span className="text-xs tabular-nums text-slate-600">{bar.value}</span>
          <span className="mt-1 w-6 rounded-t bg-[#2a78d6]" style={{ height: `${(bar.value / max) * 75}%` }} />
          <span className="-mb-6 mt-1 h-5 whitespace-nowrap text-xs text-slate-500">{bar.name}</span>
        </li>
      ))}
    </ol>
  );
}
