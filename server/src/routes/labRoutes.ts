/**
 * @file API of the Rescue Lab: pick a real failed delivery, then dry-run it.
 *
 * Connected to: mounted at `/api/ops/lab` by `opsRoutes`, behind the operator
 * login; uses `RescueLab` and read-only repository methods.
 * 
 * Rescue Lab API, where an operator can select a real failed delivery, 
 * configure different customer-response scenarios, 
 * and simulate how the AI recovery system would handle them.
 */
import { Router } from "express";
import { z } from "zod";
import type { BrandRepository } from "../repositories/BrandRepository.js";
import type { NdrRepository } from "../repositories/NdrRepository.js";
import { BRAND_ACTIONS } from "../services/brand/BrandConfig.js";
import { RescueLab } from "../services/lab/RescueLab.js";
import { FAILURES } from "../services/lab/SimulatedTms.js";
import type { NdrEvent } from "../services/tms/types.js";

const runBody = z.object({
  awb: z.string().min(1).max(40),
  today: z.iso.date(),
  blockedActions: z.array(z.enum(BRAND_ACTIONS)).default([]),
  pincodeServiceable: z.boolean().default(true),
  scenarios: z
    .array(z.object({ messages: z.array(z.string().trim().min(1).max(500)).min(1).max(8), failure: z.enum(FAILURES) }))
    .min(1)
    .max(3),
});

/** No phone number, and only the first name. */
const toCase = (event: NdrEvent) => ({
  awb: event.awb,
  brand: event.brand,
  customer: event.customer.name.split(" ")[0],
  city: event.address.city,
  reasonCode: event.reason_code,
  language: event.customer.preferred_language,
  paymentMode: event.payment_mode,
  codAmount: event.cod_amount,
  attemptNo: event.attempt_no,
  courierRemark: event.courier_remark,
});

export function labRoutes(events: NdrRepository, brands: BrandRepository): Router {
  const router = Router();
  const lab = new RescueLab(events, brands);

  router.get("/cases", async (req, res) => {
    const search = String(req.query.search ?? "").trim().toUpperCase();
    if (search) {
      const found = await events.findByAwb(search);
      return void res.json({ data: found ? [toCase(found)] : [] });
    }
    const recent = (await events.list(500)).filter((e) => !req.query.reasonCode || e.reason_code === req.query.reasonCode);
    res.json({ data: recent.slice(0, 40).map(toCase) });
  });

  router.post("/run", async (req, res) => {
    res.json({ data: await lab.run(runBody.parse(req.body)) });
  });

  return router;
}
