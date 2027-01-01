/**
 * @file Pulls house/street, landmark and pincode out of a message with code, so
 * addresses never have to be sent to an LLM.
 *
 * Connected to: used by `understanding/rules`.
 */
import type { AddressParts } from "./types.js";

const HOUSE = /(flat|house|plot|door|h\.?\s?no|building|makan|ghar\s*(?:number|no\b)|मकान|फ्लैट|घर नंबर|வீடு|\b[a-z]-\d+|\b\d+[a-z]?\s*[,\/-])/i;
const PIN_WORD = /(pin\s*code|pincode|\bpin\b|पिन\s*कोड|பின்\s*கோடு|பின்கோடு)\D{0,10}?(\d{4,7})/i;
const LANDMARK_PATTERNS = [
  /\b(?:near|opposite|behind|beside|next to|landmark)\s*:?\s+([^,.।]+)/i,
  /([^,.।]+?)\s+(?:ke\s+)?(?:paas|pass|saamne|samne|peeche)\b/i,
  /([^,.।]+?)\s*के\s*(?:पास|सामने|पीछे)/,
  /([^,.।]+?)\s*(?:அருகில்|அருகே|பக்கத்தில்)/,
];

/** The pincode in the message, including badly formed ones. */
export function findPincode(text: string): string | undefined {
  const labelled = text.match(PIN_WORD)?.[2];
  if (labelled) return labelled;
  const bare = text.match(/\b\d{6}\b/)?.[0];
  if (bare) return bare;
  // A short reply that is mostly a number, such as "Sorry, 41102 hai".
  return text.length < 40 ? text.match(/\b\d{5,7}\b/)?.[0] : undefined;
}

/** Words that introduce the address itself: everything before them is chat. */
const LEAD_IN = /^[\s\S]*?(?:full address|new address|address is|पूरा पता|முழு முகவரி)\s*(?::|-|is\b)?\s*/i;

/** Extracts whatever address parts are present; undefined if there are none. */
export function parseAddress(text: string): AddressParts | undefined {
  const pincode = findPincode(text);
  let landmark: string | undefined;
  for (const pattern of LANDMARK_PATTERNS) {
    landmark = text.match(pattern)?.[1]?.trim();
    if (landmark) break;
  }

  let line1: string | undefined;
  const body = text.replace(LEAD_IN, "");
  const start = body.search(HOUSE);
  if (start >= 0) {
    const parts = body
      .slice(start)
      .split(/[,।]|\.(?=\s|$)/)
      .map((part) => part.trim())
      .filter(Boolean);
    const end = parts.findIndex(
      (part) => PIN_WORD.test(part) || (landmark && part.includes(landmark)) || /^\d{5,7}$/.test(part),
    );
    line1 = parts.slice(0, end === -1 ? parts.length : end).join(", ") || undefined;
  }

  if (!line1 && !landmark && !pincode) return undefined;
  return { line1, landmark, pincode };
}
