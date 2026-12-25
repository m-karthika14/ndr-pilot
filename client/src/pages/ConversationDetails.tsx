/**
 * @file One shipment: chat history, timeline, takeover and operator replies.
 *
 * Connected to: route `/ops/conversations/:id` in `App`; uses `api`, `useLive`
 * and `components/ui`.
 */
import { useState, type FormEvent, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { label, LANGUAGES, Page, StatusBadge } from "../components/ui";
import { useLive } from "../hooks";
import type { Detail } from "../types";

const BUBBLE = {
  customer: "mr-auto bg-slate-100",
  agent: "ml-auto bg-emerald-100",
  operator: "ml-auto bg-indigo-100",
};

const VOICE = {
  none: "Not offered",
  waiting: "Waiting for the customer",
  active: "In progress",
  ended: "Ended",
  declined: "Not answered",
};

const SECONDARY = "rounded-lg border border-slate-300 px-4 py-1.5 font-medium disabled:opacity-40";

/** One labelled detail in the header card. */
function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{name}</dt>
      <dd className="mt-1 font-medium text-slate-900">{children}</dd>
    </div>
  );
}

export default function ConversationDetails() {
  const { id = "" } = useParams();
  const { data, error, refresh } = useLive(() => api<Detail>(`/conversations/${id}`), id);
  const [draft, setDraft] = useState("");
  const [actionError, setActionError] = useState("");
  const [link, setLink] = useState("");

  /** Performs an operator action, then reloads. */
  async function act(path: string, body: unknown = {}) {
    setActionError("");
    try {
      await api(`/conversations/${id}/${path}`, body);
      setActionError("");
      await refresh();
      return true;
    } catch (failure) {
      setActionError((failure as Error).message);
      return false;
    }
  }

  /** Makes a new private link to the customer's side of this chat. */
  async function createLink() {
    try {
      const { token } = await api<{ token: string }>(`/conversations/${id}/link`, {});
      setLink(`${window.location.origin}/chat/${token}`);
      await refresh();
    } catch (failure) {
      setActionError((failure as Error).message);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (draft.trim() && (await act("messages", { text: draft }))) setDraft("");
  }

  if (!data) return <Page title="Conversation"><p>{error || "Loading…"}</p></Page>;
  const optedOut = data.status === "opted_out";

  return (
    <Page title={data.awb} subtitle="Conversation and shipment timeline">
      <div className="mb-4 rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-4 sm:grid-cols-3 xl:grid-cols-6">
          <Fact name="Customer">{data.customer}, {data.city}</Fact>
          <Fact name="Brand">{data.brand}</Fact>
          <Fact name="Reason">{label(data.reasonCode)}</Fact>
          <Fact name="Language">{LANGUAGES[data.language] ?? data.language}</Fact>
          <Fact name="Status"><StatusBadge status={data.status} /></Fact>
          <Fact name="Voice call">{VOICE[data.voice]}</Fact>
        </dl>
        <div className="flex flex-wrap items-start justify-end gap-2 border-t border-slate-100 px-4 py-3">
          <div className="flex flex-col items-center">
            <button onClick={() => act("call")} disabled={optedOut || data.humanTakeover || data.voice !== "none"} className={SECONDARY}>
              Offer voice call
            </button>
            {data.humanTakeover && !optedOut && data.voice === "none" && (
              <p className="mt-1 max-w-36 text-center text-[11px] leading-tight text-rose-700">
                You have taken over.<br />Return to agent<br />to offer a call.
              </p>
            )}
          </div>
          <button onClick={createLink} className={SECONDARY}>
            Customer link
          </button>
          <button onClick={() => act(data.humanTakeover ? "release" : "takeover")} disabled={optedOut}
            className="rounded-lg bg-blue-700 px-4 py-1.5 font-medium text-white disabled:opacity-40">
            {data.humanTakeover ? "Return to agent" : "Take over"}
          </button>
        </div>
      </div>
      {link && (
        <p className="mb-3 break-all text-sm">
          Customer link (replaces any earlier one): <a className="text-blue-700 underline" href={link} target="_blank" rel="noreferrer">{link}</a>
        </p>
      )}
      {actionError && <p role="alert" className="mb-3 text-sm text-rose-700">{actionError}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 lg:col-span-2">
          <h2 className="mb-3 font-semibold">Conversation</h2>
          <ul className="space-y-2">
            {data.messages.map((message, index) => (
              <li key={index} className={`w-fit max-w-[85%] rounded-lg px-3 py-2 text-sm ${BUBBLE[message.from]}`}>
                <p className="whitespace-pre-wrap break-words">{message.text}</p>
                {message.english && message.english !== message.text && (
                  <p className="mt-1 border-t border-slate-300/70 pt-1 whitespace-pre-wrap break-words text-xs text-slate-600">
                    {message.from === "customer" ? "Understood" : "English"}: {message.english}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">{message.from}{message.channel === "voice" && " (voice)"} · {new Date(message.at).toLocaleTimeString()}</p>
              </li>
            ))}
          </ul>
          <form onSubmit={send} className="mt-4 flex gap-2">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} disabled={!data.humanTakeover || optedOut}
              aria-label="Reply" className="flex-1 rounded border border-slate-300 p-2 text-sm disabled:bg-slate-100"
              placeholder={optedOut ? "Customer opted out" : data.humanTakeover ? "Type a reply" : "Take over to reply"} />
            <button disabled={!data.humanTakeover || optedOut} className="rounded bg-slate-900 px-4 text-sm text-white disabled:opacity-40">Send</button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4">
          <h2 className="mb-3 font-semibold">Timeline</h2>
          <ol className="space-y-2 border-l border-slate-200 pl-3 text-sm">
            {data.timeline.map((entry, index) => (
              <li key={index}>
                <p>{label(entry.event)}{entry.detail && <span className="text-slate-500"> — {label(entry.detail)}</span>}</p>
                <p className="text-[11px] text-slate-400">{new Date(entry.at).toLocaleString()}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Page>
  );
}
