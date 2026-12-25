/**
 * @file Customer access to one conversation through a private link, and the demo
 * launcher that creates such a chat from a real sandbox shipment.
 *
 * Tokens are random, stored only as a hash, expire after 7 days, and issuing a
 * new one revokes the old link.
 * Connected to: used by `routes/chatRoutes`, `routes/opsRoutes` and
 * `realtime/socket`; works through `ConversationService`.
 */
import { randomBytes } from "node:crypto";
import type { Conversation, ConversationRepository } from "../../repositories/ConversationRepository.js";
import type { NdrRepository } from "../../repositories/NdrRepository.js";
import { sha256 } from "../../utils/crypto.js";
import { ConflictError, NotFoundError, type ConversationService } from "../conversation/ConversationService.js";
import type { ReasonCode } from "../tms/types.js";

const LINK_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
/** Public launcher limit, so it cannot be used to flood the sandbox. */
const DEMOS_PER_HOUR = 40;

/** "ringing" = offered and unanswered; never shown after STOP, takeover or resolution. */
function callState(c: Conversation): "none" | "ringing" | "active" {
  const open = (c.status === "awaiting_customer" || c.status === "handoff") && !c.humanTakeover;
  if (!c.voice || c.voice.endedAt) return "none";
  if (c.voice.startedAt) return c.status === "opted_out" || c.humanTakeover ? "none" : "active";
  return open ? "ringing" : "none";
}

export class ChatService {
  private recentDemos: number[] = [];

  constructor(
    private readonly repository: ConversationRepository,
    private readonly events: NdrRepository,
    private readonly conversations: ConversationService,
    /** The server's own TMS key, used by the demo launcher. */
    private readonly apiKey: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Creates a new link for a conversation and returns its token. */
  async createLink(conversationId: string): Promise<string> {
    const token = randomBytes(24).toString("base64url");
    await this.conversations.setChatToken(conversationId, sha256(token), new Date(this.now() + LINK_LIFETIME_MS).toISOString());
    return token;
  }

  /** The conversation behind a token; unknown and expired look the same. */
  async find(token: string): Promise<Conversation> {
    const found = await this.repository.findByTokenHash(sha256(token));
    if (!found || Date.parse(found.chatExpiresAt ?? "") <= this.now()) throw new NotFoundError("This chat link is not valid");
    return found;
  }

  /** What the customer may see: no surname, phone, address field or internal notes. */
  async view(token: string) {
    const c = await this.find(token);
    return {
      brand: c.brand,
      customer: c.customerName.split(" ")[0]!,
      awb: c.awb,
      reasonCode: c.reasonCode,
      language: c.language,
      status: c.status,
      withHuman: c.humanTakeover,
      call: callState(c),
      // `english` is a console note and never goes to the customer.
      messages: c.messages.map(({ english: _english, ...message }) => message),
    };
  }

  /** Delivers a customer message and returns the updated view. */
  async send(token: string, text: string, channel?: "voice") {
    await this.conversations.receive((await this.find(token)).id, text, channel);
    return this.view(token);
  }

  /** Answers or hangs up the voice call offered on this chat. */
  async call(token: string, action: "start" | "end") {
    const { id } = await this.find(token);
    await (action === "start" ? this.conversations.startVoiceCall(id) : this.conversations.endVoiceCall(id));
    return this.view(token);
  }

  /** Starts a chat for an uncontacted shipment and returns its link token. */
  async startDemo(reasonCode?: ReasonCode): Promise<string> {
    const hourAgo = this.now() - 60 * 60 * 1000;
    this.recentDemos = this.recentDemos.filter((at) => at > hourAgo);
    if (this.recentDemos.length >= DEMOS_PER_HOUR) throw new ConflictError("Demo limit reached, try again later");

    const used = new Set((await this.repository.list()).map((c) => c.awb));
    const candidates = (await this.events.list(500)).filter(
      (event) => !used.has(event.awb) && (!reasonCode || event.reason_code === reasonCode),
    );
    // Some phones may have opted out; try a few before giving up.
    for (const event of candidates.slice(0, 5)) {
      this.recentDemos.push(this.now());
      const { id, messages } = await this.conversations.startFromEvent(event, this.apiKey, "demo");
      if (messages.length) return this.createLink(id);
    }
    throw new ConflictError("No shipment is available for a demo yet");
  }
}
