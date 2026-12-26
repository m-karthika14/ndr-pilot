/**
 * @file API behind the operations console: login, list with filters, detail,
 * takeover, operator messages and metrics.
 *
 * Connected to: mounted at `/api/ops` by `app.ts`; uses `OperatorAuth`,
 * `metrics`, `views`, `ConversationService` and the repositories.
 */
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { ChatService } from "../services/chat/ChatService.js";
import type { CostRepository } from "../repositories/CostRepository.js";
import type { BrandRepository } from "../repositories/BrandRepository.js";
import type { ConversationRepository } from "../repositories/ConversationRepository.js";
import type { NdrRepository } from "../repositories/NdrRepository.js";
import { BRAND_ACTIONS, BRANDS, LANGUAGE_CODES, TONES } from "../services/brand/BrandConfig.js";
import { NotFoundError, type ConversationService } from "../services/conversation/ConversationService.js";
import type { OperatorAuth } from "../services/ops/auth.js";
import { computeCost, type CostSettings } from "../services/ops/cost.js";
import { DIMENSIONS, explore, type Filters } from "../services/ops/explore.js";
import { computeMetrics } from "../services/ops/metrics.js";
import { toDetail, toSummary } from "../services/ops/views.js";
import { labRoutes } from "./labRoutes.js";
import { ndrRoutes } from "./ndrRoutes.js";

export interface OpsDependencies {
  auth: OperatorAuth;
  conversations: ConversationService;
  repository: ConversationRepository;
  events: NdrRepository;
  chat: ChatService;
  brands: BrandRepository;
  costs: CostRepository;
  costSettings: CostSettings;
}

const brandBody = z.object({
  brand: z.enum(BRANDS),
  tone: z.enum(TONES),
  allowedActions: z.array(z.enum(BRAND_ACTIONS)),
  languages: z.array(z.enum(LANGUAGE_CODES)).min(1, "Choose at least one language"),
  voiceEnabled: z.boolean(),
});

const FILTERS = ["status", "reasonCode", "brand", "language"] as const;

/** Rejects requests without a valid operator token. */
const requireOperator = (auth: OperatorAuth): RequestHandler => (req, res, next) => {
  if (auth.verify(req.headers.authorization?.replace(/^Bearer /, ""))) return next();
  res.status(401).json({ error: "Please log in" });
};

export function opsRoutes({ auth, conversations, repository, events, chat, costs, costSettings, brands }: OpsDependencies): Router {
  const router = Router();

  router.post("/login", (req, res) => {
    const { password } = z.object({ password: z.string().max(200) }).parse(req.body);
    const token = auth.login(password);
    if (!token) return void res.status(401).json({ error: "Wrong password" });
    res.json({ token });
  });

  router.use(requireOperator(auth));
  router.use("/ndr", ndrRoutes(events));
  router.use("/lab", labRoutes(events, brands));

  router.get("/conversations", async (req, res) => {
    const search = String(req.query.search ?? "").toLowerCase();
    const takeover = req.query.takeover === "true";
    const list = (await repository.list())
      .filter((c) => FILTERS.every((key) => !req.query[key] || c[key] === req.query[key]))
      .filter((c) => !takeover || c.humanTakeover)
      .filter((c) => !search || c.awb.toLowerCase().includes(search))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ total: list.length, data: list.slice(0, 200).map(toSummary) });
  });

  router.get("/conversations/:id", async (req, res) => {
    const found = await repository.get(req.params.id);
    if (!found) throw new NotFoundError("No such conversation");
    res.json(toDetail(found));
  });

  router.post("/conversations/:id/takeover", async (req, res) => {
    await conversations.setTakeover(req.params.id, true);
    res.json({ ok: true });
  });

  router.post("/conversations/:id/release", async (req, res) => {
    await conversations.setTakeover(req.params.id, false);
    res.json({ ok: true });
  });

  router.post("/conversations/:id/messages", async (req, res) => {
    const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
    await conversations.sendAsOperator(req.params.id, text);
    res.json({ ok: true });
  });

  router.post("/conversations/:id/link", async (req, res) => {
    res.json({ token: await chat.createLink(req.params.id) });
  });

  router.post("/conversations/:id/call", async (req, res) => {
    await conversations.requestVoiceCall(req.params.id);
    res.json({ ok: true });
  });

  router.get("/brands", async (_req, res) => {
    res.json({ data: await Promise.all(BRANDS.map((brand) => brands.get(brand))) });
  });

  router.post("/brands", async (req, res) => {
    await brands.save(brandBody.parse(req.body));
    res.json({ ok: true });
  });

  router.get("/explore", async (req, res) => {
    const filters: Filters = {};
    for (const dimension of DIMENSIONS) {
      const value = req.query[dimension];
      if (typeof value === "string" && value) filters[dimension] = value;
    }
    res.json(explore(await repository.list(), filters));
  });

  router.get("/metrics", async (_req, res) => {
    const all = await repository.list();
    const metrics = computeMetrics(all);
    const since = all.map((c) => c.createdAt).sort()[0];
    const cost = computeCost({ usage: await costs.totals(), settings: costSettings, since, rescued: metrics.rescued });
    res.json({ ...metrics, cost, ndrEvents: await events.count(), eventsByReason: await events.countByReason() });
  });

  return router;
}
