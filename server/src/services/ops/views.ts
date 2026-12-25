/**
 * @file What the console is allowed to see of a conversation. Keys, phone hashes
 * and surnames stay on the server.
 *
 * Connected to: used by `routes/opsRoutes`; mirrored by `client/src/types.ts`.
 */
import type { Conversation } from "../../repositories/ConversationRepository.js";

export function toSummary(c: Conversation) {
  return {
    id: c.id,
    awb: c.awb,
    brand: c.brand,
    customer: c.customerName.split(" ")[0],
    city: c.city,
    reasonCode: c.reasonCode,
    language: c.language,
    status: c.status,
    outcome: c.outcome ?? null,
    humanTakeover: c.humanTakeover,
    source: c.source,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/** Where the conversation's single voice call has got to. */
function voiceState({ voice }: Conversation) {
  if (!voice) return "none";
  if (voice.endedAt) return voice.startedAt ? "ended" : "declined";
  return voice.startedAt ? "active" : "waiting";
}

export function toDetail(c: Conversation) {
  return { ...toSummary(c), voice: voiceState(c), messages: c.messages, timeline: c.timeline };
}
