/**
 * @file Two chart forms built with plain elements: horizontal bars to compare
 * categories and columns to show change over days. Each shows one measure in one
 * colour. Bars are buttons: clicking one selects it and fades the rest, and
 * hovering shows the detail. Widths and heights animate when the data changes.
 *
 * Connected to: used by `components/Explorer`.
 */

export interface Bar {
  /** Raw value, used as the filter. */
  key: string;
  name: string;
  value: number;
  /** Extra text shown on hover. */
  hint?: string;
}

interface Props {
  bars: Bar[];
  selected?: string;
  onPick: (key: string) => void;
  /** Appended to printed values, such as "%". */
  unit?: string;
}

const Empty = () => <p className="py-6 text-center text-sm text-slate-500">Nothing matches.</p>;

const tone = (bar: Bar, selected?: string) =>
  `bg-[#2a78d6] group-hover:bg-[#1c5cab] ${selected && selected !== bar.key ? "opacity-30" : ""}`;

const Tip = ({ bar, className }: { bar: Bar; className: string }) => (
  <span role="tooltip" className={`pointer-events-none absolute z-10 hidden whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow-lg group-hover:block group-focus-visible:block ${className}`}>
    {bar.name}{bar.hint ? `: ${bar.hint}` : ""}
  </span>
);

export function BarList({ bars, selected, onPick, unit = "" }: Props) {
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  if (!bars.length) return <Empty />;
  return (
    <ul className="space-y-0.5">
      {bars.map((bar, i) => (
        <li key={bar.key}>
          <button onClick={() => onPick(bar.key)} aria-pressed={selected === bar.key}
            className={`group relative grid w-full grid-cols-[minmax(0,11rem)_1fr_3.5rem] items-center gap-3 rounded px-1 py-1 text-left text-sm transition hover:bg-slate-100 ${selected === bar.key ? "bg-blue-50 font-medium" : ""}`}>
            <span className="truncate text-slate-600">{bar.name}</span>
            <span className="h-3.5">
              <span className={`block h-full origin-left animate-grow-x rounded-r transition-all duration-700 ${tone(bar, selected)}`}
                style={{ width: `${(bar.value / max) * 100}%`, minWidth: bar.value ? 2 : 0, animationDelay: `${i * 80}ms` }} />
            </span>
            <span className="text-right tabular-nums">{bar.value.toLocaleString("en-IN")}{unit}</span>
            <Tip bar={bar} className="-top-6 left-44" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Columns({ bars, selected, onPick, unit = "" }: Props) {
  const max = Math.max(...bars.map((bar) => bar.value), 1);
  if (!bars.length) return <Empty />;
  return (
    <ol className="flex h-48 items-end gap-2 border-b border-slate-200">
      {bars.map((bar, i) => (
        <li key={bar.key} className="flex h-full flex-1 justify-center">
          <button onClick={() => onPick(bar.key)} aria-pressed={selected === bar.key}
            className="group relative flex h-full w-full max-w-24 flex-col items-center justify-end rounded-t transition hover:bg-slate-100">
            <span className="text-xs font-medium tabular-nums text-slate-600">{bar.value}{unit}</span>
            <span className={`mt-1 w-8 origin-bottom animate-grow-y rounded-t transition-all duration-700 ${tone(bar, selected)}`}
              style={{ height: `${(bar.value / max) * 75}%`, animationDelay: `${i * 90}ms` }} />
            <span className="-mb-6 mt-1 h-5 whitespace-nowrap text-xs text-slate-500">{bar.name}</span>
            <Tip bar={bar} className="top-0" />
          </button>
        </li>
      ))}
    </ol>
  );
}
