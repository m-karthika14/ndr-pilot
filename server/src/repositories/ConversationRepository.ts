/**
 * @file Conversation records and their storage contract. Each record holds its
 * messages and timeline. Also keeps the STOP suppression list.
 *
 * Connected to: used by `ConversationService` and `ReminderService`;
 * implemented by `InMemoryConversationRepository` and `MongoConversationRepository`.
 */
import type { ConversationStatus } from "../services/recovery/engine.js";
import type { TmsAction } from "../services/tms/actions.js";
import type { ReasonCode } from "../services/tms/types.js";
import type { Language } from "../services/understanding/types.js";

export interface Message {
  from: "agent" | "customer" | "operator";
  text: string;
  at: string;
  /** Set for messages spoken or heard on a voice call. */
  channel?: "voice";
  /** For the console: the English reply, or what a customer message was understood to mean. */
  english?: string;
}

export interface TimelineEvent {
  at: string;
  event: string;
  detail?: string;
}

export interface Conversation {
  id: string;
  /** "auto" = started by outreach; "eval" = started through the test hooks; "demo" = from the landing page. */
  source: "auto" | "eval" | "demo";
  /** Hash of the customer chat link token, and when it stops working. */
  chatTokenHash?: string;
  chatExpiresAt?: string;
  awb: string;
  brand: string;
  reasonCode: ReasonCode;
  city: string;
  customerName: string;
  phoneHash: string;
  /** TMS API key, encrypted with `SecretBox`. */
  sealedTmsKey: string;
  language: Language;
  status: ConversationStatus;
  humanTakeover: boolean;
  outcome?: string;
  reminderSentAt?: string;
  /** The single voice call this conversation may get. */
  voice?: { queuedAt: string; startedAt?: string; endedAt?: string };
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  /** A confirmed change the TMS never acknowledged, waiting for a limited retry. */
  pendingWrite?: { action: TmsAction; actionId: string; retries: number; nextAt: string };
  messages: Message[];
  timeline: TimelineEvent[];
}

export interface ConversationRepository {
  save(conversation: Conversation): Promise<void>;
  get(id: string): Promise<Conversation | undefined>;
  list(): Promise<Conversation[]>;
  findByTokenHash(hash: string): Promise<Conversation | undefined>;
  /** Records that this phone (hashed, per tenant) must not be messaged again. */
  suppress(key: string): Promise<void>;
  isSuppressed(key: string): Promise<boolean>;
}
