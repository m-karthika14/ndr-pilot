/**
 * @file Builds the Express application. It does not listen or connect to
 * anything, so tests can use it directly.
 *
 * Connected to: called by `server.ts`; mounts `opsRoutes`, `chatRoutes` and `evalRoutes`, and
 * turns errors into HTTP responses.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import { ZodError } from "zod";
import { chatRoutes } from "./routes/chatRoutes.js";
import { evalRoutes } from "./routes/evalRoutes.js";
import { opsRoutes, type OpsDependencies } from "./routes/opsRoutes.js";
import { ConflictError, ConversationService, NotFoundError } from "./services/conversation/ConversationService.js";
import { TmsRejectedError, TmsUnavailableError } from "./services/tms/errors.js";
import type { Logger } from "./utils/logger.js";

export interface AppDependencies {
  ops: OpsDependencies;
  /** Present only when the evaluation hooks are enabled. */
  conversations?: ConversationService;
  logger?: Logger;
  /** Folder of the built React app, served on the same URL as the API. */
  clientDir?: string;
}

export function createApp({ ops, conversations, logger, clientDir }: AppDependencies): Express {
  const app = express();
  app.use(express.json({ limit: "100kb" }));
  app.get("/api/health", (_req, res) => void res.json({ ok: true }));
  app.use("/api/ops", opsRoutes(ops));
  app.use("/api", chatRoutes(ops.chat));
  if (conversations) app.use("/api/eval", evalRoutes(conversations));

  if (clientDir && existsSync(clientDir)) {
    app.use(express.static(clientDir));
    // Browser routes such as /ops are handled by React, so send them the page.
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
      res.sendFile(join(clientDir, "index.html"));
    });
  }

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status =
      error instanceof ZodError ? 400
      : error instanceof NotFoundError ? 404
      : error instanceof ConflictError ? 409
      : error instanceof TmsRejectedError ? error.status
      : error instanceof TmsUnavailableError ? 503
      : (error as { status?: number }).status ?? 500;
    // Only the class name and message: request bodies can hold keys and addresses.
    if (status >= 500) logger?.error({ name: error.name, message: error.message }, "request failed");
    res.status(status).json({ error: status >= 500 ? "Something went wrong" : error.message });
  };
  app.use(onError);
  return app;
}
