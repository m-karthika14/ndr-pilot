/**
 * @file Finds conversations that have gone quiet and follows up: one reminder,
 * then hand-over to the operations team, and finally closing as "no response".
 * State is in the database, so a restart does not lose or repeat reminders.
 *
 * Connected to: started by `server.ts`; calls `ConversationService.followUp`
 * `closeIfAbandoned` and `retryWrite`.
 */
import type { ConversationRepository } from "../../repositories/ConversationRepository.js";
import type { ConversationService } from "./ConversationService.js";

export class ReminderService {
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly repository: ConversationRepository,
    private readonly conversations: Pick<ConversationService, "followUp" | "closeIfAbandoned" | "retryWrite">,
    private readonly quietMs: number,
    private readonly now: () => number = Date.now,
    private readonly closeMs = 24 * 60 * 60_000,
  ) {}

  start(intervalMs = 60_000): void {
    this.timer = setInterval(() => void this.sweep().catch(() => {}), intervalMs);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  /** Follows up on every conversation whose last message is old and unanswered. */
  async sweep(): Promise<void> {
    for (const conversation of await this.repository.list()) {
      if (conversation.pendingWrite && Date.parse(conversation.pendingWrite.nextAt) <= this.now()) {
        await this.conversations.retryWrite(conversation.id);
        continue;
      }
      const last = conversation.messages.at(-1);
      if (!last || last.from === "customer") continue;
      const silentMs = this.now() - Date.parse(last.at);
      if (silentMs >= this.closeMs) {
        await this.conversations.closeIfAbandoned(conversation.id);
      }
      if (conversation.status === "awaiting_customer" && last.from === "agent" && silentMs >= this.quietMs) {
        await this.conversations.followUp(conversation.id);
      }
    }
  }
}
