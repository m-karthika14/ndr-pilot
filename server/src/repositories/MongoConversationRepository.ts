/**
 * @file `ConversationRepository` backed by MongoDB.
 *
 * Connected to: implements `ConversationRepository` using `ConversationModel`;
 * selected in `server.ts`.
 */
import { ConversationModel, SuppressionModel } from "../models/ConversationModel.js";
import type { Conversation, ConversationRepository } from "./ConversationRepository.js";

export class MongoConversationRepository implements ConversationRepository {
  async save(conversation: Conversation): Promise<void> {
    await ConversationModel.replaceOne({ id: conversation.id }, conversation, { upsert: true });
  }

  async get(id: string): Promise<Conversation | undefined> {
    const found = await ConversationModel.findOne({ id }, { _id: 0, __v: 0 }).lean<Conversation>().exec();
    return found ?? undefined;
  }

  async findByTokenHash(hash: string): Promise<Conversation | undefined> {
    const found = await ConversationModel.findOne({ chatTokenHash: hash }, { _id: 0, __v: 0 }).lean<Conversation>().exec();
    return found ?? undefined;
  }

  list(): Promise<Conversation[]> {
    return ConversationModel.find({}, { _id: 0, __v: 0 }).sort({ updatedAt: -1 }).limit(5000).lean<Conversation[]>().exec();
  }

  async suppress(key: string): Promise<void> {
    await SuppressionModel.updateOne({ key }, { key }, { upsert: true });
  }

  async isSuppressed(key: string): Promise<boolean> {
    return (await SuppressionModel.exists({ key })) !== null;
  }
}
