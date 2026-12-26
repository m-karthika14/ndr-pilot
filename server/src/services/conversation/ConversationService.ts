/**
 * @file Application logic around the agent: starting conversations, delivering
 * messages, the timeline, STOP suppression and human takeover.
 *
 * Connected to: called by `routes/evalRoutes` and `ReminderService`; runs the
 * graph from `agents/ndrGraph`; stores through `ConversationRepository`.
 */
import { randomUUID } from "node:crypto";
import { successReply, type NdrGraph, type AgentState, type RunContext } from "../../agents/ndrGraph/graph.js";
import { InMemoryBrandRepository, type BrandRepository } from "../../repositories/BrandRepository.js";
import type { Conversation, ConversationRepository, Message } from "../../repositories/ConversationRepository.js";
import { type SecretBox, sha256 } from "../../utils/crypto.js";
import { pickLanguage } from "../brand/BrandConfig.js";
import { todayIst } from "../../utils/dates.js";
import { TmsActionService, type ActionOutcome } from "../tms/TmsActionService.js";
import type { TmsClient } from "../tms/TmsClient.js";
import type { TmsAction } from "../tms/actions.js";
import type { NdrEvent } from "../tms/types.js";
import { describe } from "../understanding/describe.js";
import { understandByRules } from "../understanding/rules.js";
import type { Intent, Language } from "../understanding/types.js";
import { render, type Reply } from "./templates.js";

export type TmsGateway = Pick<TmsClient, "getNdrByAwb" | "getShipment" | "write" | "checkPincode">;

export class NotFoundError extends Error {}
/** The request is valid but not allowed in the conversation's current state. */
export class ConflictError extends Error {}

/** Background retries for an unacknowledged change, then it is left to the team. */
export const MAX_WRITE_RETRIES = 3;

/** Replies that may mean the customer has changed their mind. */
const CHANGES_MIND: Intent[] = [
  "deny", "reschedule", "provide_address", "pay_online", "cancel", "not_ordered",
  "family_ordered", "no_need", "abusive", "opt_out",
];

export interface ConversationServiceDependencies {
  repository: ConversationRepository;
  graph: NdrGraph;
  tmsFor: (apiKey: string) => TmsGateway;
  secrets: SecretBox;
  /** Per-brand rules; defaults (everything allowed) when omitted. */
  brands?: BrandRepository;
  now?: () => number;
  /** Wait between background retries of an unacknowledged change. */
  retryDelayMs?: number;
  /** Called after every saved change. */
  onChange?: (conversationId: string) => void;
}

export class ConversationService {
  /** Serialises work per conversation so two messages cannot write twice. */
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly now: () => number;
  private readonly brands: BrandRepository;

  constructor(private readonly deps: ConversationServiceDependencies) {
    this.now = deps.now ?? Date.now;
    this.brands = deps.brands ?? new InMemoryBrandRepository();
  }

  /** Reads the shipment's NDR from the TMS and sends the opening message. */
  async start(awb: string, apiKey: string): Promise<{ id: string; messages: string[] }> {
    const ndr = await this.deps.tmsFor(apiKey).getNdrByAwb(awb);
    if (!ndr) throw new NotFoundError(`No NDR for ${awb}`);
    return this.open(ndr, apiKey, "eval");
  }

  /** Same, for an event already fetched by the poller. */
  startFromEvent(ndr: NdrEvent, apiKey: string, source: "auto" | "demo" = "auto"): Promise<{ id: string; messages: string[] }> {
    return this.open(ndr, apiKey, source);
  }

  private async open(ndr: NdrEvent, apiKey: string, source: Conversation["source"]): Promise<{ id: string; messages: string[] }> {
    const conversation = this.newConversation(ndr, apiKey, source);
    if (await this.deps.repository.isSuppressed(this.suppressionKey(conversation))) {
      conversation.status = "opted_out";
      this.log(conversation, "not_contacted", "customer previously sent STOP");
      await this.persist(conversation);
      return { id: conversation.id, messages: [] };
    }

    const brand = await this.brands.get(ndr.brand);
    conversation.language = pickLanguage(brand, conversation.language);
    const reply: Reply = {
      key: "open", reason: ndr.reason_code, name: ndr.customer.name.split(" ")[0]!, brand: ndr.brand,
      tone: brand.tone,
      canPrepay: brand.allowedActions.includes("prepaid"),
      canFixAddress: brand.allowedActions.includes("address"),
    };
    const opening = render(reply, conversation.language);
    await this.deps.graph.updateState(this.config(conversation.id), {
      language: conversation.language,
      lastQuestion: opening,
    });
    this.log(conversation, "conversation_started", ndr.reason_code);
    this.addMessage(conversation, "agent", opening, undefined, render(reply, "en"));
    await this.persist(conversation);
    return { id: conversation.id, messages: [opening] };
  }

  /** Handles one customer message; resolves after any TMS write has finished. */
  receive(id: string, text: string, channel?: "voice"): Promise<string[]> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      // Only a call that was actually started counts as voice.
      const spoken = channel === "voice" && conversation.voice?.startedAt && !conversation.voice.endedAt ? "voice" : undefined;
      this.addMessage(conversation, "customer", text, spoken);
      this.log(conversation, "customer_message");

      // After STOP nothing is sent; during takeover only the operator replies.
      if (conversation.status === "opted_out" || conversation.humanTakeover) {
        // The operator still gets the English note; the rules need no model call.
        conversation.messages.at(-1)!.english = describe(understandByRules(text));
        await this.persist(conversation);
        return [];
      }

      const run: RunContext = {
        conversationId: id,
        shipment: {
          awb: conversation.awb,
          reasonCode: conversation.reasonCode,
          city: conversation.city,
          customerName: conversation.customerName,
        },
        tms: this.deps.tmsFor(this.deps.secrets.open(conversation.sealedTmsKey)),
        today: todayIst(this.now()),
        brand: await this.brands.get(conversation.brand),
      };
      const result = (await this.deps.graph.invoke({ text }, this.config(id, run))) as AgentState;
      await this.record(conversation, result, spoken);
      await this.persist(conversation);
      return result.replies;
    });
  }

  /** Sets the customer link; any earlier link stops working. */
  setChatToken(id: string, hash: string, expiresAt: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      conversation.chatTokenHash = hash;
      conversation.chatExpiresAt = expiresAt;
      this.log(conversation, "chat_link_created");
      await this.persist(conversation);
    });
  }

  /** Pauses or resumes the agent for one conversation. */
  setTakeover(id: string, on: boolean): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      conversation.humanTakeover = on;
      if (on) this.cancelRetry(conversation, "a person took over");
      conversation.updatedAt = this.timestamp();
      this.log(conversation, on ? "operator_took_over" : "operator_released");
      await this.persist(conversation);
    });
  }

  /** A message typed by an operator. Refused unless they hold the conversation, or after STOP. */
  sendAsOperator(id: string, text: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      if (conversation.status === "opted_out") throw new ConflictError("Customer sent STOP and must not be messaged");
      if (!conversation.humanTakeover) throw new ConflictError("Take over the conversation first");
      this.addMessage(conversation, "operator", text);
      this.log(conversation, "operator_message");
      await this.persist(conversation);
    });
  }

  /** An operator offers the voice call by hand. */
  requestVoiceCall(id: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      this.assertCallable(conversation);
      if (conversation.voice) throw new ConflictError("This conversation has already had its call");
      if (!(await this.brands.get(conversation.brand)).voiceEnabled) throw new ConflictError("This brand has voice calls turned off");
      this.queueVoice(conversation);
      await this.persist(conversation);
    });
  }

  /** The customer answers the queued call. */
  startVoiceCall(id: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      this.assertCallable(conversation);
      if (!conversation.voice || conversation.voice.startedAt) throw new ConflictError("There is no call to answer");
      conversation.voice.startedAt = this.timestamp();
      conversation.updatedAt = conversation.voice.startedAt;
      this.log(conversation, "voice_call_started");
      await this.persist(conversation);
    });
  }

  /** Hang up, or decline if it was never answered. */
  endVoiceCall(id: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      if (!conversation.voice || conversation.voice.endedAt) return;
      conversation.voice.endedAt = this.timestamp();
      conversation.updatedAt = conversation.voice.endedAt;
      this.log(conversation, conversation.voice.startedAt ? "voice_call_ended" : "voice_call_declined");
      await this.persist(conversation);
    });
  }

  /** No call after STOP, during takeover, or once the shipment is sorted. */
  private assertCallable(conversation: Conversation): void {
    if (conversation.status !== "awaiting_customer" && conversation.status !== "handoff") {
      throw new ConflictError("This conversation is not open for a call");
    }
    if (conversation.humanTakeover) throw new ConflictError("An operator is handling this conversation");
  }

  private queueVoice(conversation: Conversation): void {
    if (conversation.voice) return;
    conversation.voice = { queuedAt: this.timestamp() };
    conversation.updatedAt = conversation.voice.queuedAt;
    this.log(conversation, "voice_call_queued");
  }

  /** Sends the single reminder, or hands over if one was already sent. */
  followUp(id: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      if (conversation.status !== "awaiting_customer" || conversation.humanTakeover) return;
      if (conversation.reminderSentAt) {
        conversation.status = "handoff";
        this.log(conversation, "handoff", "no reply after reminder");
        if ((await this.brands.get(conversation.brand)).voiceEnabled) this.queueVoice(conversation);
      } else {
        conversation.reminderSentAt = this.timestamp();
        const reminder: Reply = { key: "reminder" };
        this.addMessage(conversation, "agent", render(reminder, conversation.language), undefined, render(reminder, "en"));
        this.log(conversation, "reminder_sent");
      }
      await this.persist(conversation);
    });
  }

  /**
   * Closes a chat the customer has abandoned: one handed over for silence, or one
   * an operator holds and got no answer to. Nothing is written to the TMS,
   * because silence is not a refusal. A later message reopens it.
   */
  closeIfAbandoned(id: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      const held = conversation.humanTakeover && conversation.status === "awaiting_customer";
      // A handoff after a failed write or unclear replies still needs the team.
      const last = conversation.timeline.filter((e) => e.event === "handoff" || e.event === "customer_message").at(-1);
      const silent = conversation.status === "handoff" && last?.detail === "no reply after reminder";
      if (!held && !silent) return;
      conversation.status = "closed";
      conversation.humanTakeover = false;
      conversation.updatedAt = this.timestamp();
      if (conversation.voice) conversation.voice.endedAt ??= conversation.updatedAt;
      this.log(conversation, "closed_no_response");
      await this.persist(conversation);
    });
  }

  /**
   * Tries an unacknowledged change again, at most `MAX_WRITE_RETRIES` times. The
   * same action id is reused and the shipment is read first, so it cannot be
   * applied twice. The customer is told only once the TMS confirms it.
   */
  retryWrite(id: string): Promise<void> {
    return this.serially(id, async () => {
      const conversation = await this.load(id);
      const pending = conversation.pendingWrite;
      if (!pending || Date.parse(pending.nextAt) > this.now()) return;
      const { action } = pending;

      const brand = await this.brands.get(conversation.brand);
      const stale = action.type === "reattempt" && action.date < todayIst(this.now());
      const forbidden = action.type !== "opt_out" && !brand.allowedActions.includes(action.type);
      if (stale || forbidden) {
        this.cancelRetry(conversation, stale ? "the date has passed" : "the brand no longer allows it");
        await this.persist(conversation);
        return;
      }

      const tms = this.deps.tmsFor(this.deps.secrets.open(conversation.sealedTmsKey));
      const outcome = await new TmsActionService(tms).execute(conversation.awb, pending.actionId, action);
      pending.retries += 1;
      this.log(conversation, `tms_${action.type}`, `${outcome.status}, retry ${pending.retries} of ${MAX_WRITE_RETRIES}`);
      conversation.updatedAt = this.timestamp();

      if (outcome.status === "applied" || outcome.status === "already_applied") {
        delete conversation.pendingWrite;
        if (action.type !== "opt_out") await this.completeAfterRetry(conversation, action, outcome);
      } else if (outcome.status === "rejected" || pending.retries >= MAX_WRITE_RETRIES) {
        delete conversation.pendingWrite;
        this.log(conversation, "retry_gave_up", "left to the team");
      } else {
        pending.nextAt = this.retryAt();
      }
      await this.persist(conversation);
    });
  }

  /** Marks the conversation resolved and tells the customer. */
  private async completeAfterRetry(conversation: Conversation, action: TmsAction, outcome: ActionOutcome): Promise<void> {
    conversation.status = "resolved";
    conversation.outcome = action.type;
    conversation.resolvedAt ??= this.timestamp();
    // Keep the agent's memory in step, so a later "yes" does not reopen anything.
    const config = this.config(conversation.id);
    const { memory } = (await this.deps.graph.getState(config)).values as AgentState;
    await this.deps.graph.updateState(config, { memory: { ...memory, status: "resolved", proposal: undefined } });
    const reply = successReply(action, outcome);
    this.addMessage(conversation, "agent", render(reply, conversation.language), undefined, render(reply, "en"));
  }

  private cancelRetry(conversation: Conversation, why: string): void {
    if (!conversation.pendingWrite) return;
    delete conversation.pendingWrite;
    this.log(conversation, "retry_cancelled", why);
  }

  private retryAt(): string {
    return new Date(this.now() + (this.deps.retryDelayMs ?? 5 * 60_000)).toISOString();
  }

  /** Copies the result of one agent run onto the conversation record. */
  private async record(conversation: Conversation, result: AgentState, channel?: "voice"): Promise<void> {
    conversation.language = result.language;
    conversation.status = result.memory.status;
    // The message being answered is the last one until the replies are added.
    conversation.messages.at(-1)!.english = describe(result.heard);
    this.log(conversation, "understood", result.heard.intent);

    // An opt-out is always worth finishing; anything else yields to a change of mind.
    if (conversation.pendingWrite?.action.type !== "opt_out" && (result.performed || CHANGES_MIND.includes(result.heard.intent))) {
      this.cancelRetry(conversation, "customer sent something new");
    }

    if (result.performed) {
      const { action, outcome } = result.performed;
      if (outcome === "unconfirmed") {
        conversation.pendingWrite = { action, actionId: `${conversation.id}-${result.actionCount}`, retries: 0, nextAt: this.retryAt() };
        this.log(conversation, "retry_scheduled", action.type);
      }
      this.log(conversation, `tms_${action.type}`, outcome);
      // An opt-out must not erase an earlier rescue from the metrics.
      const succeeded = outcome === "applied" || outcome === "already_applied";
      if (succeeded && (action.type !== "opt_out" || !conversation.outcome)) conversation.outcome = action.type;
    }
    if (conversation.status === "opted_out") await this.deps.repository.suppress(this.suppressionKey(conversation));
    if (conversation.status === "resolved") conversation.resolvedAt ??= this.timestamp();
    if (conversation.status === "handoff") this.log(conversation, "handoff");
    const sources = result.decision!.replies;
    result.replies.forEach((text, i) => this.addMessage(conversation, "agent", text, channel, render(sources[i]!, "en")));
  }

  /** Saves and tells listeners (the ops console) that the record changed. */
  private async persist(conversation: Conversation): Promise<void> {
    await this.deps.repository.save(conversation);
    this.deps.onChange?.(conversation.id);
  }

  private newConversation(ndr: NdrEvent, apiKey: string, source: Conversation["source"]): Conversation {
    const preferred = ndr.customer.preferred_language;
    const at = this.timestamp();
    return {
      id: randomUUID(),
      source,
      awb: ndr.awb,
      brand: ndr.brand,
      reasonCode: ndr.reason_code,
      city: ndr.address.city,
      customerName: ndr.customer.name,
      phoneHash: sha256(ndr.customer.phone),
      sealedTmsKey: this.deps.secrets.seal(apiKey),
      // Unknown preference: open in English and switch to whatever they reply in.
      language: (preferred === "hi" || preferred === "ta" || preferred === "hinglish" ? preferred : "en") as Language,
      status: "awaiting_customer",
      humanTakeover: false,
      createdAt: at,
      updatedAt: at,
      messages: [],
      timeline: [],
    };
  }

  /** STOP applies to the phone number within the same TMS tenant. */
  private suppressionKey(conversation: Conversation): string {
    return sha256(`${this.deps.secrets.open(conversation.sealedTmsKey)}:${conversation.phoneHash}`);
  }

  private config(id: string, run?: RunContext) {
    return { configurable: { thread_id: id, run } };
  }

  private async load(id: string): Promise<Conversation> {
    const conversation = await this.deps.repository.get(id);
    if (!conversation) throw new NotFoundError("No such conversation");
    return conversation;
  }

  private addMessage(conversation: Conversation, from: Message["from"], text: string, channel?: "voice", english?: string): void {
    conversation.updatedAt = this.timestamp();
    conversation.messages.push({ from, text, at: conversation.updatedAt, ...(channel ? { channel } : {}), ...(english ? { english } : {}) });
  }

  private log(conversation: Conversation, event: string, detail?: string): void {
    conversation.timeline.push({ at: this.timestamp(), event, detail });
  }

  private timestamp(): string {
    return new Date(this.now()).toISOString();
  }

  /** Runs `task` after any earlier task for the same conversation. */
  private serially<T>(id: string, task: () => Promise<T>): Promise<T> {
    const result = (this.queues.get(id) ?? Promise.resolve()).then(task, task);
    const settled = result.catch(() => {});
    this.queues.set(id, settled);
    void settled.then(() => {
      if (this.queues.get(id) === settled) this.queues.delete(id);
    });
    return result;
  }
}
