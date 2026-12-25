/**
 * @file Voice call inside the chat page, using the browser's speech engine: the
 * agent's messages are read aloud and the customer's answer is transcribed and
 * sent like a typed message, so the same rules and confirmations apply.
 *
 * This is not a telephone call. Speech recognition needs Chrome or Edge, and the
 * browser vendor processes the audio; other browsers can type during the call.
 * Connected to: shown by `pages/CustomerChat`.
 */
import { useEffect, useRef, useState } from "react";

const SPEECH_LANG: Record<string, string> = { en: "en-IN", hinglish: "en-IN", hi: "hi-IN", ta: "ta-IN" };

/** The parts of the Web Speech API used here (not in TypeScript's DOM types). */
interface Recognition {
  lang: string;
  onresult: (event: { results: { 0: { 0: { transcript: string } } } }) => void;
  onend: () => void;
  onerror: (event: { error: string }) => void;
  start(): void;
  abort(): void;
}
type RecognitionWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

interface Props {
  state: "ringing" | "active";
  brand: string;
  language: string;
  /** The agent's latest message. */
  prompt: string;
  onAnswer: () => void;
  onHangUp: () => void;
  onSpeech: (text: string) => void;
}

export default function VoiceCall({ state, brand, language, prompt, onAnswer, onHangUp, onSpeech }: Props) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const recognition = useRef<Recognition>(undefined);
  const Engine = (window as RecognitionWindow).SpeechRecognition ?? (window as RecognitionWindow).webkitSpeechRecognition;

  function stop() {
    recognition.current?.abort();
    window.speechSynthesis?.cancel();
    setListening(false);
  }

  function listen() {
    if (!Engine) return;
    recognition.current?.abort();
    const engine = new Engine();
    engine.lang = SPEECH_LANG[language] ?? "en-IN";
    engine.onresult = (event) => {
      // Spoken numbers often arrive in groups ("411 021"); join them for pincodes.
      onSpeech(event.results[0][0].transcript.replace(/(\d)\s+(?=\d)/g, "$1"));
    };
    engine.onend = () => setListening(false);
    engine.onerror = (event) => setProblem(event.error === "not-allowed" ? "Microphone access was refused. You can type instead." : "I didn't catch that. Tap the microphone or type.");
    recognition.current = engine;
    setProblem("");
    setListening(true);
    engine.start();
  }

  // Read each new agent message aloud, then listen for the answer.
  useEffect(() => {
    if (state !== "active" || !window.speechSynthesis) return;
    stop();
    const speech = new SpeechSynthesisUtterance(prompt.replace(/https?:\/\/\S+/g, "the link in your chat"));
    speech.lang = SPEECH_LANG[language] ?? "en-IN";
    speech.onend = () => listen();
    window.speechSynthesis.speak(speech);
    return stop;
  }, [state, prompt]);

  const button = "rounded-full px-4 py-2 text-sm font-medium text-white";
  return (
    <div role="region" aria-label="Voice call" className="bg-slate-900 p-3 text-center text-white">
      <p className="text-sm font-semibold">{state === "ringing" ? `Incoming voice call from ${brand} delivery support` : "Voice call in progress"}</p>
      {state === "active" && (
        <p className="mt-1 text-xs text-slate-300">
          {!Engine ? "Speech input isn't supported in this browser. Type your answer below." : problem || (listening ? "Listening…" : "Speaking…")}
        </p>
      )}
      <div className="mt-2 flex justify-center gap-2">
        {state === "ringing" ? (
          <button onClick={onAnswer} className={`${button} bg-emerald-600`}>Answer</button>
        ) : (
          Engine && <button onClick={listen} disabled={listening} className={`${button} bg-slate-700 disabled:opacity-50`}>Microphone</button>
        )}
        <button onClick={() => { stop(); onHangUp(); }} className={`${button} bg-rose-600`}>{state === "ringing" ? "Decline" : "Hang up"}</button>
      </div>
    </div>
  );
}
