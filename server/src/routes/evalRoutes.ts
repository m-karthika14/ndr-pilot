/**
 * @file The two test hooks required by the challenge. Paths and response shapes
 * must not change. Mounted only when `ENABLE_EVAL_HOOKS=true`.
 *
 * Connected to: mounted by `app.ts`; calls `ConversationService`.
 * 
1. Start a new conversation using an AWB number and TMS API key.
2. Send messages to an existing conversation.
3. Receive the conversation's responses.
 */
import { Router } from "express";
import { z } from "zod";
import type { ConversationService } from "../services/conversation/ConversationService.js";

const startBody = z.object({ awb: z.string().min(1).max(64), tms_api_key: z.string().min(1).max(200) });
const messageBody = z.object({ text: z.string().max(2000) });
const wrap = (messages: string[]) => messages.map((text) => ({ text }));

export function evalRoutes(conversations: ConversationService): Router {
  const router = Router();

  router.post("/conversations", async (req, res) => {
    const { awb, tms_api_key } = startBody.parse(req.body);
    const started = await conversations.start(awb, tms_api_key);
    res.json({ conversation_id: started.id, messages: wrap(started.messages) });
  });

  router.post("/conversations/:id/messages", async (req, res) => {
    const { text } = messageBody.parse(req.body);
    res.json({ messages: wrap(await conversations.receive(req.params.id, text)) });
  });

  return router;
}
