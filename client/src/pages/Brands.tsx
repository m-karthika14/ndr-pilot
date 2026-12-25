/**
 * @file Per-brand tone, allowed actions, languages and voice calls.
 *
 * Connected to: route `/ops/brands` in `App`; reads and saves `/api/ops/brands`.
 */
import { useEffect, useState } from "react";
import { api } from "../api";
import { Card, field, label, LANGUAGES, Page } from "../components/ui";

interface Brand {
  brand: string;
  tone: "friendly" | "formal";
  allowedActions: string[];
  languages: string[];
  voiceEnabled: boolean;
}

const ACTIONS: Record<string, string> = {
  reattempt: "New delivery slot",
  address: "Address change",
  prepaid: "Switch to prepaid",
  rto: "Return to origin",
};

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

function Checks({ title, options, chosen, onChange }: { title: string; options: Record<string, string>; chosen: string[]; onChange: (next: string[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{title}</legend>
      {Object.entries(options).map(([value, name]) => (
        <label key={value} className="mr-4 inline-flex items-center gap-2 py-1 text-sm">
          <input type="checkbox" checked={chosen.includes(value)} onChange={() => onChange(toggle(chosen, value))} />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

function BrandCard({ initial }: { initial: Brand }) {
  const [brand, setBrand] = useState(initial);
  const [result, setResult] = useState("");
  const change = (patch: Partial<Brand>) => {
    setBrand({ ...brand, ...patch });
    setResult("");
  };

  async function save() {
    try {
      await api("/brands", brand);
      setResult("Saved");
    } catch (failure) {
      setResult((failure as Error).message);
    }
  }

  return (
    <Card title={brand.brand}>
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm">
          Tone
          <select className={field} value={brand.tone} onChange={(e) => change({ tone: e.target.value as Brand["tone"] })}>
            <option value="friendly">{label("friendly")}</option>
            <option value="formal">{label("formal")}</option>
          </select>
        </label>
        <Checks title="Allowed actions" options={ACTIONS} chosen={brand.allowedActions} onChange={(allowedActions) => change({ allowedActions })} />
        <Checks title="Languages" options={LANGUAGES} chosen={brand.languages} onChange={(languages) => change({ languages })} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={brand.voiceEnabled} onChange={(e) => change({ voiceEnabled: e.target.checked })} />
          Offer a voice call when the customer does not reply
        </label>
        <div className="flex items-center gap-3">
          <button onClick={save} className="rounded-lg bg-blue-700 px-4 py-1.5 text-sm font-medium text-white">Save</button>
          <span role="status" className="text-sm text-slate-600">{result}</span>
        </div>
      </div>
    </Card>
  );
}

export default function Brands() {
  const [brands, setBrands] = useState<Brand[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ data: Brand[] }>("/brands").then(({ data }) => setBrands(data)).catch((failure: Error) => setError(failure.message));
  }, []);

  return (
    <Page title="Brand settings" subtitle="What the agent may say and do for each brand. Customers can always opt out." error={error}>
      <div className="grid gap-4 lg:grid-cols-2">
        {brands?.map((brand) => <BrandCard key={brand.brand} initial={brand} />) ?? <p className="text-sm text-slate-500">Loading…</p>}
      </div>
    </Page>
  );
}
