/**
 * @file What "understanding a customer message" produces.
 *
 * Connected to: returned by the interpreters; consumed by `recovery/engine`.
 * It carries facts only. It never decides what to do.
 */
import type { Slot } from "../tms/types.js";

export const INTENTS = [
  "confirm",
  "deny",
  "reschedule",
  "provide_address",
  "pay_online",
  "cancel",
  "not_ordered",
  "family_ordered",
  "no_need",
  "ask_discount",
  "abusive",
  "off_topic",
  "opt_out",
  "unclear",
] as const;

export type Intent = (typeof INTENTS)[number];

export type Language = "en" | "hinglish" | "hi" | "ta";

export interface AddressParts {
  line1?: string;
  landmark?: string;
  /** As typed, even if invalid, so it can be rejected. */
  pincode?: string;
}

export interface Understanding {
  intent: Intent;
  /** Days from today the customer asked for. */
  dayOffset?: number;
  /** Weekday name they used instead, 0 = Sunday. */
  weekday?: number;
  slot?: Slot;
  address?: AddressParts;
}

/** Turns one message into {@link Understanding}. */
export interface Interpreter {
  interpret(text: string, context: { names: string[]; lastQuestion: string }): Promise<Understanding>;
}
