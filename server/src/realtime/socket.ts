/**
 * @file Pushes "something changed" over Socket.IO to logged-in consoles and to
 * the one customer whose chat changed. No message content travels here; clients
 * fetch it through the API.
 *
 * Connected to: created in `server.ts`; `ConversationService.onChange` calls the
 * returned function.
 */
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { OperatorAuth } from "../services/ops/auth.js";

export function createRealtime(
  http: HttpServer,
  auth: OperatorAuth,
  /** Conversation id for a chat token, or undefined. */
  resolveChat: (token: string) => Promise<string | undefined>,
): (conversationId: string) => void {
  const io = new Server(http);
  io.use(async (socket, next) => {
    const { token, chatToken } = socket.handshake.auth as { token?: string; chatToken?: string };
    if (auth.verify(token)) {
      await socket.join("ops");
      return next();
    }
    const id = chatToken ? await resolveChat(chatToken).catch(() => undefined) : undefined;
    if (!id) return next(new Error("unauthorised"));
    await socket.join(`chat:${id}`);
    next();
  });
  return (id) => void io.to(["ops", `chat:${id}`]).emit("conversation:updated", { id });
}
