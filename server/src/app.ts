/**
 * @file Builds the Express application. It does not listen or connect to
 * anything, so tests can use it directly.
 *
 * Connected to: called by `server.ts`; mounts `ndrRoutes` and `evalRoutes`, and
 * turns errors into HTTP responses.
 */
import express, { type ErrorRequestHandler, type Express } from "express";
import { ZodError } from "zod";
import type { NdrRepository } from "./repositories/NdrRepository.js";
import { evalRoutes } from "./routes/evalRoutes.js";
import { ndrRoutes } from "./routes/ndrRoutes.js";
import { ConversationService, NotFoundError } from "./services/conversation/ConversationService.js";
import { TmsRejectedError, TmsUnavailableError } from "./services/tms/errors.js";
import type { Logger } from "./utils/logger.js";

export interface AppDependencies {
  ndrRepository: NdrRepository;
  /** Present only when the evaluation hooks are enabled. */
  conversations?: ConversationService;
  logger?: Logger;
}

export function createApp({ ndrRepository, conversations, logger }: AppDependencies): Express {
  const app = express();
  app.use(express.json({ limit: "100kb" }));
  app.get("/api/health", (_req, res) => void res.json({ ok: true }));
  app.use("/api/ndr", ndrRoutes(ndrRepository));
  if (conversations) app.use("/api/eval", evalRoutes(conversations));

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status =
      error instanceof ZodError ? 400
      : error instanceof NotFoundError ? 404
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
