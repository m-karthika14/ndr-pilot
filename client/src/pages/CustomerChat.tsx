/**
 * @file The customer's WhatsApp-style chat for one shipment, opened with a
 * private link.
 *
 * Connected to: route `/chat/:token` in `App`; uses the public chat API and
 * `useLive` (so operator replies and reminders appear by themselves).
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { publicApi } from "../api";
import BackButton from "../components/BackButton";
import VoiceCall from "../components/VoiceCall";
import { label } from "../components/ui";
import { useLive } from "../hooks";

interface ChatView {
  brand: string;
  customer: string;
  awb: string;
  reasonCode: string;
  language: "en" | "hinglish" | "hi" | "ta";
  status: string;
  withHuman: boolean;
  call: "none" | "ringing" | "active";
  messages: { from: "agent" | "customer" | "operator"; text: string; at: string; channel?: "voice" }[];
}

/** One-tap answers; the agent understands each of them. */
const QUICK_REPLIES: Record<ChatView["language"], string[]> = {
  en: ["Yes", "No", "Tomorrow morning", "STOP"],
  hinglish: ["Haan", "Nahi", "Kal subah", "STOP"],
  hi: ["हाँ", "नहीं", "कल सुबह", "STOP"],
  ta: ["ஆம்", "இல்லை", "நாளை காலை", "STOP"],
};

const STATUS_TEXT: Record<string, string> = {
  awaiting_customer: "Waiting for your reply",
  resolved: "Confirmed",
  handoff: "Our team will follow up",
  closed: "Chat closed",
  opted_out: "You have opted out",
};

export default function CustomerChat() {
  const { token = "" } = useParams();
  const { data, error, refresh } = useLive(() => publicApi<ChatView>(`/chat/${token}`), token, { chatToken: token });
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<string>();
  const [sendError, setSendError] = useState("");
  const end = useRef<HTMLLIElement>(null);

  // The braces matter: newer browsers return a promise from scrollIntoView, which
  // React would otherwise try to call as a cleanup function.
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [data?.messages.length, sending]);

  async function call(action: "start" | "end") {
    try {
      await publicApi(`/chat/${token}/call/${action}`, {});
      setSendError("");
    } catch (failure) {
      setSendError((failure as Error).message);
    }
    await refresh();
  }

  async function send(text: string, channel?: "voice") {
    if (!text.trim() || sending) return;
    setSending(text);
    setDraft("");
    try {
      await publicApi(`/chat/${token}/messages`, { text, channel });
      setSendError("");
    } catch (failure) {
      setSendError((failure as Error).message);
      setDraft(text);
    }
    await refresh();
    setSending(undefined);
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  if (!data) return <p className="p-6 text-center">{error || "Loading…"}</p>;
  const optedOut = data.status === "opted_out";

  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col bg-[#efeae2]">
      <header className="flex items-center gap-3 bg-emerald-800 p-3 text-white">
        <BackButton iconOnly className="-mr-1 text-emerald-100 hover:bg-emerald-700" />
        <span aria-hidden className="grid size-10 place-items-center rounded-full bg-white font-bold text-emerald-800">{data.brand[0]}</span>
        <div>
          <h1 className="font-semibold">{data.brand} · Delivery support</h1>
          <p className="text-xs text-emerald-100">{data.withHuman ? "Chatting with our team" : "Online"}</p>
        </div>
      </header>
      <p className="bg-white px-3 py-2 text-xs text-slate-600">
        Order {data.awb} · {label(data.reasonCode)} · <strong>{STATUS_TEXT[data.status] ?? data.status}</strong>
      </p>

      {data.call !== "none" && (
        <VoiceCall
          state={data.call}
          brand={data.brand}
          language={data.language}
          prompt={data.messages.filter((message) => message.from === "agent").at(-1)?.text ?? ""}
          onAnswer={() => call("start")}
          onHangUp={() => call("end")}
          onSpeech={(text) => send(text, "voice")}
        />
      )}

      <ul aria-live="polite" className="flex-1 space-y-2 overflow-y-auto p-3">
        {data.messages.map((message, index) => (
          <li key={index} className={`w-fit max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm ${message.from === "customer" ? "ml-auto bg-[#d9fdd3]" : "bg-white"}`}>
            {message.from === "operator" && <p className="text-xs font-semibold text-indigo-700">Delivery team</p>}
            <p className="whitespace-pre-wrap break-words">{message.text}</p>
            <p className="mt-1 text-right text-[10px] text-slate-500">{message.channel === "voice" && "Voice · "}{new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
          </li>
        ))}
        {sending && (
          <>
            <li className="ml-auto w-fit max-w-[85%] rounded-lg bg-[#d9fdd3] px-3 py-2 text-sm opacity-70">{sending}</li>
            {!data.withHuman && <li className="w-fit animate-pulse rounded-lg bg-white px-3 py-2 text-sm text-slate-500">typing…</li>}
          </>
        )}
        <li ref={end} />
      </ul>

      {sendError && <p role="alert" className="bg-rose-50 px-3 py-1 text-xs text-rose-700">{sendError}</p>}
      {/* Suggestions only while we are waiting for an answer. */}
      {data.status === "awaiting_customer" && (
        <div className="flex flex-wrap gap-2 px-3 pb-2">
          {QUICK_REPLIES[data.language].map((reply) => (
            <button key={reply} onClick={() => send(reply)} disabled={!!sending}
              className="rounded-full border border-emerald-700 bg-white px-3 py-1 text-xs text-emerald-800 disabled:opacity-40">{reply}</button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="flex gap-2 bg-slate-100 p-2">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} disabled={optedOut} maxLength={1000} aria-label="Message"
          placeholder={optedOut ? "You will not receive further messages" : "Type a message"}
          className="flex-1 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm disabled:bg-slate-200" />
        <button disabled={optedOut || !!sending} className="rounded-full bg-emerald-700 px-4 text-sm text-white disabled:opacity-40">Send</button>
      </form>
    </div>
  );
}
