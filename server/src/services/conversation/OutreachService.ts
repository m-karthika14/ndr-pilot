/**
 * @file Starts conversations for new failed deliveries without anyone asking:
 * NDR event -> agent -> customer.
 *
 * A total cap stops the demo from opening thousands of chats (and reminders).
 * Connected to: runs after each sync in `NdrPoller`; reads `NdrRepository` and
 * `ConversationRepository`; calls `ConversationService.startFromEvent`.
 */
import type { ConversationRepository } from "../../repositories/ConversationRepository.js";
import type { NdrRepository } from "../../repositories/NdrRepository.js";
import type { ConversationService } from "./ConversationService.js";

export class OutreachService {
  constructor(
    private readonly events: NdrRepository,
    private readonly conversations: ConversationRepository,
    private readonly agent: Pick<ConversationService, "startFromEvent">,
    private readonly apiKey: string,
    private readonly limit: number,
  ) {}

  /** Contacts the newest uncontacted events until the cap is reached. */
  async run(): Promise<number> {
    const existing = await this.conversations.list();
    const contacted = new Set(existing.map((c) => c.awb));
    let remaining = this.limit - existing.filter((c) => c.source === "auto").length;
    let started = 0;
    for (const event of await this.events.list(this.limit + contacted.size)) {
      if (remaining <= 0) break;
      if (contacted.has(event.awb)) continue;
      await this.agent.startFromEvent(event, this.apiKey);
      contacted.add(event.awb);
      remaining--;
      started++;
    }
    return started;
  }
}
