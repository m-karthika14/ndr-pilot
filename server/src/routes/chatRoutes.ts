/**
 * @file Public API for the customer chat. The unguessable token in the path is
 * the only credential.
 *
 * Connected to: mounted at `/api` by `app.ts`; calls `ChatService`.
 */
import { Router } from "express";
import { z } from "zod";
import type { ChatService } from "../services/chat/ChatService.js";

const demoBody = z.object({
  reasonCode: z
    .enum(["CUSTOMER_NOT_REACHABLE", "ADDRESS_ISSUE", "FUTURE_DELIVERY_REQUESTED", "CUSTOMER_REFUSED", "COD_NOT_READY"])
    .optional(),
});
const messageBody = z.object({ text: z.string().trim().min(1).max(1000) });

export function chatRoutes(chat: ChatService): Router {
  const router = Router();

  router.post("/demo/conversations", async (req, res) => {
    res.json({ token: await chat.startDemo(demoBody.parse(req.body ?? {}).reasonCode) });
  });
  router.get("/chat/:token", async (req, res) => {
    res.json(await chat.view(req.params.token));
  });
  router.post("/chat/:token/messages", async (req, res) => {
    res.json(await chat.send(req.params.token, messageBody.parse(req.body).text));
  });

  return router;
}
