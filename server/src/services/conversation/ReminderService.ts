/**
 * @file Finds conversations that have gone quiet and follows up: one reminder,
 * then hand-over to the operations team. State is in the database, so a restart
 * does not lose or repeat reminders.
 *
 * Connected to: started by `server.ts`; calls `ConversationService.followUp`.
 */
import type { ConversationRepository } from "../../repositories/ConversationRepository.js";
import type { ConversationService } from "./ConversationService.js";

export class ReminderService {
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly repository: ConversationRepository,
    private readonly conversations: Pick<ConversationService, "followUp">,
    private readonly quietMs: number,
    private readonly now: () => number = Date.now,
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
      const last = conversation.messages.at(-1);
      const quiet = last && last.from === "agent" && this.now() - Date.parse(last.at) >= this.quietMs;
      if (conversation.status === "awaiting_customer" && quiet) await this.conversations.followUp(conversation.id);
    }
  }
}
