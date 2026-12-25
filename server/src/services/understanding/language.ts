/**
 * @file Detects which of the four supported languages a message is written in.
 *
 * Connected to: used by `agents/ndrGraph/graph` to pick the reply language.
 */
import type { Language } from "./types.js";

const HINGLISH =
  /\b(hai|hain|nahi|nahin|haan|han|kal|parso|aaj|subah|shaam|sham|dopahar|kar|karo|doge|kijiye|mera|meri|mujhe|paas|galat|sahi|theek|thik|kyun|kyu|kya|toh|chahiye|baad|paise|lunga|dunga|pe|tha|thi|wapas|bhej)\b/i;

/** Returns undefined when the text gives no clue (e.g. "STOP" or a number). */
export function detectLanguage(text: string): Language | undefined {
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  if (HINGLISH.test(text)) return "hinglish";
  return /[a-z]{3,}.*\s.*[a-z]{2,}/i.test(text) ? "en" : undefined;
}
