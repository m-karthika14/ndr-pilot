/**
 * @file Mongoose models for the `conversations` and `suppressions` collections.
 *
 * Connected to: used only by `MongoConversationRepository`.
 */
import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    awb: { type: String, index: true },
    status: { type: String, index: true },
    chatTokenHash: { type: String, unique: true, sparse: true },
  },
  // The other fields are typed by the `Conversation` interface.
  { strict: false, collection: "conversations", minimize: false },
);

const suppressionSchema = new mongoose.Schema(
  { key: { type: String, required: true, unique: true } },
  { collection: "suppressions", timestamps: true },
);

export const ConversationModel = mongoose.model("Conversation", conversationSchema);
export const SuppressionModel = mongoose.model("Suppression", suppressionSchema);
