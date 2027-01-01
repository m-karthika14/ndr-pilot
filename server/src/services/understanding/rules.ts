/**
 * @file Rule-based understanding of common replies in the four languages.
 *
 * It is free, instant and private, so it runs first; only messages it returns
 * "unclear" for go to the LLM.
 * Connected to: uses `addressParser`; called by `HybridInterpreter`.
 */
import { findPincode, parseAddress } from "./addressParser.js";
import type { Intent, Understanding } from "./types.js";
import type { Slot } from "../tms/types.js";

/** The whole reply, without punctuation at the end. */
const wholeMessage = (text: string): string => text.trim().replace(/[.!।\s]+$/g, "").toLowerCase();

/** "There is no need", with nothing to say what is not needed. */
const NO_NEED =
  /^(no,?\s+)?(no need|not needed|not required|(zaroorat|zarurat|jarurat) (nahi|nahin)( hai)?|(ज़रूरत|जरूरत) नहीं( है)?|தேவை(யில்லை| இல்லை)|வேண்டியதில்லை)([,\s]+(thanks|thank you|ji))?$/;

/**
 * A request to stop that comes with abuse ("you idiot, stop"). "Stop wasting my
 * time" and "stop this nonsense" are complaints, not requests to opt out.
 */
function demandsStop(text: string): boolean {
  const lower = text.toLowerCase();
  if (/\bstop\b(?!\s+(wasting|this|the|it|your)\b)/.test(lower)) return true;
  return /(message|msg|sms|call)\w*\s+(band|mat)\b|(मैसेज|संदेश|कॉल).{0,12}(बंद|मत)|(செய்தி|மெசேஜ்|அழைப்ப).{0,20}(நிறுத்த|வேண்டாம்)/.test(lower);
}

/** "I never ordered this", including the common "oder" misspelling. */
const NOT_ORDERED =
  /\b(never|not|did ?n[o']?t|have ?n[o']?t|nobody|no ?one)\s+(even\s+)?(order(ed)?|oder(ed)?)\b|\border\s+(hi\s+)?(nahi|nahin)\s+(kiya|diya|ki)\b|\bkisi ne (order )?(nahi|nahin)\b|ऑर्डर (ही )?नहीं (किया|दिया)|ऑर्डर नहीं मंगवाया|ஆர்டர் (செய்யவில்லை|பண்ணல)/i;

/** "My brother ordered it": the parcel is recognised after all. */
const FAMILY_ORDERED =
  /\b(mother|mom|mum|father|dad|brother|sister|wife|husband|son|daughter|family|friend|roommate)\b.{0,20}\b(ordered|placed|did)\b|\b(mummy|papa|bhai|bhaiya|behen|didi|biwi|pati|beta|beti) ne\b|(मम्मी|पापा|भाई|बहन|पत्नी|पति|बेटे|बेटी) ने|(அம்மா|அப்பா|அண்ணன்|தம்பி|அக்கா|தங்கை|மனைவி|கணவர்).{0,30}(ஆர்டர்|செய்தார்)/i;

/** Latin words need word boundaries; Devanagari and Tamil are matched as substrings. */
const has = (text: string, latin: RegExp, native: string[] = []): boolean =>
  latin.test(text) || native.some((word) => text.includes(word));

/** True only for an explicit request to stop messages, not "stop wasting my time". */
export function isOptOut(text: string): boolean {
  const whole = wholeMessage(text);
  return (
    /^(please\s+)?(stop|unsubscribe|opt[\s-]?out|स्टॉप|நிறுத்து)(\s+please)?$/.test(whole) ||
    /\b(stop (messaging|texting|contacting)( me)?|do not (message|contact) me|message mat (karo|bhejo|karna)|bhejna band (karo|kar do))\b/.test(whole) ||
    ["मैसेज मत", "संदेश मत", "செய்தி அனுப்பாதீர்கள்"].some((p) => whole.includes(p))
  );
}

function findSlot(text: string): Slot | undefined {
  if (has(text, /\b(morning|subah|subha)\b/i, ["सुबह", "காலை"])) return "morning";
  if (has(text, /\b(afternoon|dopahar|dophar|noon|lunch)\b/i, ["दोपहर", "மதியம்", "பிற்பகல்"])) return "afternoon";
  if (has(text, /\b(evening|eve|evng|shaam|sham)\b/i, ["शाम", "மாலை"])) return "evening";
  // Clock times: "after 6", "around 5", "11 am".
  const clock = text.match(/\b(?:after|around|at|by)\s+(\d{1,2})\b|\b(\d{1,2})\s*(?:am|pm|baje)\b/i);
  const hour = Number(clock?.[1] ?? clock?.[2]);
  if (hour >= 9 && hour <= 11) return "morning";
  if (hour === 12 || (hour >= 1 && hour <= 3)) return "afternoon";
  if (hour >= 4 && hour <= 8) return "evening";
  return undefined;
}

function findDayOffset(text: string): number | undefined {
  if (has(text, /\b(day after( tomorrow)?|parso|parson)\b/i, ["परसों", "நாளை மறுநாள்", "நாளன்னைக்கு"])) return 2;
  if (has(text, /\b(tomorrow|tmrw|kal)\b/i, ["कल", "நாளை"])) return 1;
  if (has(text, /\b(today|aaj|tonight)\b/i, ["आज", "இன்று"])) return 0;
  const inDays = text.match(/\b(\d)\s*(days?|din)\b/i)?.[1] ?? text.match(/(\d)\s*(दिन|நாள்|நாட்கள்)/)?.[1];
  return inDays ? Number(inDays) : undefined;
}

/**
 * Day names from Sunday. Speech recognition often writes an English day in the
 * script of the call ("मंडे", "மண்டே"), so those spellings are listed too.
 */
const WEEKDAYS = [
  ["sunday", "ravivaa?r", "रविवार", "इतवार", "संडे", "ஞாயிறு", "ஞாயிற்று", "சண்டே"],
  ["monday", "somvaa?r", "सोमवार", "मंडे", "திங்கள்", "திங்கட்", "மண்டே"],
  ["tuesday", "mangalvaa?r", "मंगलवार", "ट्यूसडे", "ट्यूज़डे", "செவ்வாய்", "டியூஸ்டே"],
  ["wednesday", "budhvaa?r", "बुधवार", "वेडनेसडे", "புதன்", "வெட்னஸ்டே"],
  ["thursday", "guruvaa?r", "गुरुवार", "बृहस्पतिवार", "थर्सडे", "வியாழ", "தர்ஸ்டே"],
  ["friday", "shukravaa?r", "शुक्रवार", "फ्राइडे", "வெள்ளி", "ஃப்ரைடே", "பிரைடே"],
  ["saturday", "shanivaa?r", "शनिवार", "सैटरडे", "சனிக்கிழமை", "சாட்டர்டே"],
].map((names) => new RegExp(names.join("|"), "i"));

function findWeekday(text: string): number | undefined {
  const index = WEEKDAYS.findIndex((day) => day.test(text));
  return index === -1 ? undefined : index;
}

/** Classifies a message; returns intent "unclear" when no rule is sure. */
export function understandByRules(text: string): Understanding {
  const just = (intent: Intent): Understanding => ({ intent });
  if (isOptOut(text)) return just("opt_out");
  if (has(text, /\b(idiot|useless|stupid|nonsense|bakwas|pagal|bewakoof|shut up|harass\w*|wasting my time|baar baar (message|call)|bekaa?r|dimaa?g mat|pareshaan mat|worst company|go to hell)\b/i,
      ["बेवकूफ", "पागल", "बकवास", "बेकार", "परेशान मत", "பயனற்ற", "தொல்லை", "முட்டாள்"])) {
    return just(demandsStop(text) ? "opt_out" : "abusive");
  }
  if (NO_NEED.test(wholeMessage(text))) return just("no_need");
  if (NOT_ORDERED.test(text)) return just("not_ordered");
  if (FAMILY_ORDERED.test(text)) return just("family_ordered");
  if (has(text, /\b(discount|refund|cashback|compensation|free delivery|\d+\s*% off)\b/i, ["छूट", "रिफंड", "தள்ளுபடி", "பணத்தைத் திருப்ப"]))
    return just("ask_discount");

  const address = parseAddress(text);
  if (address?.line1 || address?.pincode || findPincode(text)) return { intent: "provide_address", address };

  if (has(text, /\b(online|prepaid|upi|pay now|card se|gpay|phonepe|paytm)\b/i, ["ऑनलाइन", "ஆன்லைன"])) return just("pay_online");
  if (has(text, /\b(cancel|don'?t want|do not want|nahi chahiye|nahin chahiye|return (it|kar)|wapas (le|bhej))/i,
      ["नहीं चाहिए", "वापस", "रद्द", "வேண்டாம்", "திருப்பி", "ரத்து"])) return just("cancel");
  if (has(text, /\b(match|cricket|score|weather|movie|election|joke)\b/i, ["मैच", "क्रिकेट", "மேட்ச்", "கிரிக்கெட்"])) return just("off_topic");

  const slot = findSlot(text);
  const dayOffset = findDayOffset(text);
  const day = findWeekday(text);
  if (slot || dayOffset !== undefined || day !== undefined) return { intent: "reschedule", slot, dayOffset, weekday: day };

  // Yes/no only for short messages: a long sentence containing "ok" may mean something else.
  if (text.trim().length <= 30) {
    if (has(text, /^\W*(no|nope|nahi|nahin|galat|wrong)\b/i, ["नहीं", "गलत", "இல்லை", "தவறு"])) return just("deny");
    if (has(text, /^\W*(yes|yeah|yep|ya|ok|okay|sure|correct|confirm|confirmed|haan|han|haa|ha|ji|sahi|theek|thik|done)\b/i,
        ["हाँ", "हां", "सही", "ठीक", "ஆம்", "ஆமாம்", "சரி"])) return just("confirm");
  }
  return { intent: "unclear", address };
}
