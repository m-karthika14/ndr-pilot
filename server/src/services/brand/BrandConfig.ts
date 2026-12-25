/**
 * @file What each brand allows: tone, actions and languages. A brand with no
 * saved settings gets everything, in a friendly tone.
 *
 * Connected to: stored by `repositories/BrandRepository`; read by
 * `ConversationService`; enforced by `recovery/engine`; edited in the console.
 */
import type { Language } from "../understanding/types.js";

export const BRANDS = [
  "Bewakoof", "boAt", "Bombay Shaving Co", "Lenskart Lite", "Mamaearth",
  "Plum", "Snitch", "Sugar Cosmetics", "The Souled Store", "Wakefit",
] as const;

/** Changes a brand may switch off. Opting out is always allowed. */
export const BRAND_ACTIONS = ["reattempt", "address", "prepaid", "rto"] as const;
export const LANGUAGE_CODES = ["en", "hinglish", "hi", "ta"] as const;
export const TONES = ["friendly", "formal"] as const;

export type BrandAction = (typeof BRAND_ACTIONS)[number];
export type Tone = (typeof TONES)[number];

export interface BrandConfig {
  brand: string;
  tone: Tone;
  allowedActions: BrandAction[];
  languages: Language[];
  /** Offer a voice call to customers who do not reply. */
  voiceEnabled: boolean;
}

export const defaultBrandConfig = (brand: string): BrandConfig => ({
  brand,
  tone: "friendly",
  allowedActions: [...BRAND_ACTIONS],
  languages: [...LANGUAGE_CODES],
  voiceEnabled: true,
});

/** `wanted` if the brand supports it, else the brand's first language. */
export const pickLanguage = (config: BrandConfig, wanted: Language): Language =>
  config.languages.includes(wanted) ? wanted : (config.languages[0] ?? "en");
