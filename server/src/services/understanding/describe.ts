/**
 * @file A short English note on what a customer message was understood to mean,
 * so the ops team can follow a chat or call in any language. Built from the
 * structured result only: no translation service, no model call, no cost.
 *
 * Connected to: used by `ConversationService`; shown by the ops conversation page.
 */
import type { Intent, Understanding } from "./types.js";

const MEANING: Record<Intent, string> = {
  confirm: "Yes",
  deny: "No",
  reschedule: "Wants another delivery",
  provide_address: "Sent an address",
  pay_online: "Wants to pay online",
  cancel: "Wants to cancel the order",
  not_ordered: "Says they did not order this",
  family_ordered: "Says someone at home ordered it",
  no_need: "Said there is no need",
  ask_discount: "Asked for a discount or refund",
  abusive: "Abusive message",
  off_topic: "Off topic",
  opt_out: "Asked to stop messages",
  unclear: "Not understood by the agent",
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** For example "Wants another delivery: tomorrow, evening". */
export function describe(heard: Understanding): string {
  const days = heard.dayOffset;
  const day =
    days === undefined
      ? heard.weekday === undefined ? undefined : WEEKDAYS[heard.weekday]
      : days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  const pincode = heard.address?.pincode && `pincode ${heard.address.pincode}`;
  const details = [day, heard.slot, pincode].filter(Boolean).join(", ");
  return details ? `${MEANING[heard.intent]}: ${details}` : MEANING[heard.intent];
}
