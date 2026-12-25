/**
 * @file Pushes "something changed" to logged-in consoles over Socket.IO. Only
 * the conversation id is sent; the console fetches the details itself.
 *
 * Connected to: created in `server.ts`; `ConversationService.onChange` calls the
 * returned function.
 */
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { OperatorAuth } from "../services/ops/auth.js";

export function createRealtime(http: HttpServer, auth: OperatorAuth): (conversationId: string) => void {
  const io = new Server(http);
  io.use((socket, next) =>
    next(auth.verify(socket.handshake.auth.token as string | undefined) ? undefined : new Error("unauthorised")),
  );
  return (id) => void io.emit("conversation:updated", { id });
}
