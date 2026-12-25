/**
 * @file Voice call inside the chat page, using the browser's speech engine: the
 * agent's messages are read aloud and the customer's answer is transcribed and
 * sent like a typed message, so the same rules and confirmations apply. The call
 * box is written in the customer's language, and it says so when the device has
 * no voice for that language instead of staying silent.
 *
 * This is not a telephone call. Speech recognition needs Chrome or Edge, and the
 * browser vendor processes the audio; other browsers can type during the call.
 * Connected to: shown by `pages/CustomerChat`.
 */
import { useEffect, useRef, useState } from "react";

const SPEECH_LANG: Record<string, string> = { en: "en-IN", hinglish: "en-IN", hi: "hi-IN", ta: "ta-IN" };

interface Copy {
  incoming: string;
  active: string;
  listening: string;
  speaking: string;
  answer: string;
  decline: string;
  hangUp: string;
  microphone: string;
  replay: string;
  noVoice: string;
  noInput: string;
  refused: string;
  unheard: string;
  link: string;
}

const COPY: Record<string, Copy> = {
  en: {
    incoming: "Incoming voice call from {brand} delivery support", active: "Voice call in progress",
    listening: "Listening…", speaking: "Speaking…", answer: "Answer", decline: "Decline", hangUp: "Hang up",
    microphone: "Microphone", replay: "Play again",
    noVoice: "This device has no voice for this language. Please read the message, then answer.",
    noInput: "Speech input isn't supported in this browser. Type your answer below.",
    refused: "Microphone access was refused. You can type instead.",
    unheard: "I didn't catch that. Tap the microphone or type.", link: "the link in your chat",
  },
  hinglish: {
    incoming: "{brand} delivery support se voice call", active: "Voice call chal rahi hai",
    listening: "Sun rahe hain…", speaking: "Bol rahe hain…", answer: "Call uthayein", decline: "Mana karein", hangUp: "Call kaatein",
    microphone: "Microphone", replay: "Dobara sunein",
    noVoice: "Is device mein is bhasha ki awaaz nahi hai. Message padhkar jawab dijiye.",
    noInput: "Is browser mein bolkar jawab nahi de sakte. Neeche type kijiye.",
    refused: "Microphone ki permission nahi mili. Aap type kar sakte hain.",
    unheard: "Samajh nahi aaya. Microphone dabayein ya type karein.", link: "chat mein diya link",
  },
  hi: {
    incoming: "{brand} डिलीवरी सहायता से वॉइस कॉल", active: "वॉइस कॉल चालू है",
    listening: "सुन रहे हैं…", speaking: "बोल रहे हैं…", answer: "कॉल उठाएँ", decline: "मना करें", hangUp: "कॉल काटें",
    microphone: "माइक्रोफ़ोन", replay: "दोबारा सुनें",
    noVoice: "इस डिवाइस में हिन्दी आवाज़ नहीं है। कृपया संदेश पढ़कर जवाब दें।",
    noInput: "इस ब्राउज़र में बोलकर जवाब नहीं दे सकते। नीचे लिखें।",
    refused: "माइक्रोफ़ोन की अनुमति नहीं मिली। आप लिख सकते हैं।",
    unheard: "समझ नहीं आया। माइक्रोफ़ोन दबाएँ या लिखें।", link: "चैट में दिया गया लिंक",
  },
  ta: {
    incoming: "{brand} டெலிவரி உதவியிலிருந்து குரல் அழைப்பு", active: "குரல் அழைப்பு நடக்கிறது",
    listening: "கேட்கிறோம்…", speaking: "பேசுகிறோம்…", answer: "ஏற்கவும்", decline: "நிராகரி", hangUp: "துண்டிக்கவும்",
    microphone: "மைக்ரோஃபோன்", replay: "மீண்டும் கேட்க",
    noVoice: "இந்தச் சாதனத்தில் தமிழ் குரல் இல்லை. செய்தியைப் படித்துப் பதிலளிக்கவும்.",
    noInput: "இந்த உலாவியில் பேசிப் பதிலளிக்க முடியாது. கீழே தட்டச்சு செய்யவும்.",
    refused: "மைக்ரோஃபோன் அனுமதி கிடைக்கவில்லை. தட்டச்சு செய்யலாம்.",
    unheard: "புரியவில்லை. மைக்ரோஃபோனை அழுத்தவும் அல்லது தட்டச்சு செய்யவும்.", link: "உரையாடலில் உள்ள இணைப்பு",
  },
};

/** Browsers fill the voice list a moment after the page loads. */
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const ready = window.speechSynthesis.getVoices();
  if (ready.length) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const done = () => resolve(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500);
  });
}

/** A voice for the exact locale if there is one, else any voice in that language. */
function voiceFor(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | undefined {
  const tag = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-").toLowerCase();
  const language = locale.slice(0, 2);
  return voices.find((voice) => tag(voice) === locale.toLowerCase()) ?? voices.find((voice) => tag(voice).startsWith(language));
}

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
  /** The agent's latest message, and when it was sent. */
  prompt: string;
  promptAt: string;
  onAnswer: () => void;
  onHangUp: () => void;
  onSpeech: (text: string) => void;
}

export default function VoiceCall({ state, brand, language, prompt, promptAt, onAnswer, onHangUp, onSpeech }: Props) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<"" | "refused" | "unheard">("");
  const [noVoice, setNoVoice] = useState(false);
  /** Increases whenever speech is cancelled, so a late voice list cannot restart it. */
  const turn = useRef(0);
  const copy = COPY[language] ?? COPY.en!;
  const recognition = useRef<Recognition>(undefined);
  const Engine = (window as RecognitionWindow).SpeechRecognition ?? (window as RecognitionWindow).webkitSpeechRecognition;

  function stop() {
    turn.current += 1;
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
    engine.onerror = (event) => setProblem(event.error === "not-allowed" ? "refused" : "unheard");
    recognition.current = engine;
    setProblem("");
    setListening(true);
    engine.start();
  }

  /** Reads the latest message aloud in the customer's language, then listens. */
  async function speak() {
    if (!window.speechSynthesis) return;
    stop();
    const mine = turn.current;
    const locale = SPEECH_LANG[language] ?? "en-IN";
    const voice = voiceFor(await loadVoices(), locale);
    if (mine !== turn.current) return;
    setNoVoice(!voice);
    if (!voice) return listen();
    const speech = new SpeechSynthesisUtterance(prompt.replace(/https?:\/\/\S+/g, copy.link));
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.onend = () => listen();
    window.speechSynthesis.speak(speech);
  }

  useEffect(() => {
    if (state !== "active") return;
    void speak();
    return stop;
  }, [state, promptAt]);

  const button = "rounded-full px-4 py-2 text-sm font-medium text-white";
  return (
    <div role="region" aria-label="Voice call" className="bg-slate-900 p-3 text-center text-white">
      <p className="text-sm font-semibold">{state === "ringing" ? copy.incoming.replace("{brand}", brand) : copy.active}</p>
      {state === "active" && (
        <p className="mt-1 text-xs text-slate-300">
          {!Engine ? copy.noInput : problem ? copy[problem] : listening ? copy.listening : copy.speaking}
        </p>
      )}
      {state === "active" && noVoice && <p role="status" className="mt-1 text-xs text-amber-300">{copy.noVoice}</p>}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {state === "ringing" ? (
          <button onClick={onAnswer} className={`${button} bg-emerald-600`}>{copy.answer}</button>
        ) : (
          <>
            {!noVoice && <button onClick={() => void speak()} className={`${button} bg-slate-700`}>{copy.replay}</button>}
            {Engine && <button onClick={listen} disabled={listening} className={`${button} bg-slate-700 disabled:opacity-50`}>{copy.microphone}</button>}
          </>
        )}
        <button onClick={() => { stop(); onHangUp(); }} className={`${button} bg-rose-600`}>{state === "ringing" ? copy.decline : copy.hangUp}</button>
      </div>
    </div>
  );
}
