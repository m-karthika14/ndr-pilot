/**
 * @file `ConversationRepository` held in memory, for tests and local runs.
 *
 * Connected to: implements `ConversationRepository`; selected in `server.ts`.
 */
import type { Conversation, ConversationRepository } from "./ConversationRepository.js";

export class InMemoryConversationRepository implements ConversationRepository {
  private readonly items = new Map<string, Conversation>();
  private readonly suppressed = new Set<string>();

  async save(conversation: Conversation): Promise<void> {
    this.items.set(conversation.id, structuredClone(conversation));
  }

  async get(id: string): Promise<Conversation | undefined> {
    return structuredClone(this.items.get(id));
  }

  async findByTokenHash(hash: string): Promise<Conversation | undefined> {
    return structuredClone([...this.items.values()].find((c) => c.chatTokenHash === hash));
  }

  async list(): Promise<Conversation[]> {
    return structuredClone([...this.items.values()]);
  }

  async suppress(key: string): Promise<void> {
    this.suppressed.add(key);
  }

  async isSuppressed(key: string): Promise<boolean> {
    return this.suppressed.has(key);
  }
}
