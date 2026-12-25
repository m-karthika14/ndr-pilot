/**
 * @file Read-only HTTP routes for NDR events, with customer data masked.
 *
 * Connected to: mounted by `opsRoutes` (operator login required); reads from `NdrRepository`.
 */
import { Router } from "express";
import type { NdrRepository } from "../repositories/NdrRepository.js";
import { toPublicNdr } from "../utils/mask.js";

export function ndrRoutes(repository: NdrRepository): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const events = await repository.list(limit);
    res.json({ total: await repository.count(), data: events.map(toPublicNdr) });
  });

  return router;
}
