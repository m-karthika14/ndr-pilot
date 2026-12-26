/**
 * @file Builds the real conversation service and graph around a fake in-memory
 * TMS. Used by the agent tests and by the evaluation script.
 *
 * Connected to: `tests/unit/conversation.test.ts`, `scripts/eval.ts`.
 */
import { MemorySaver } from "@langchain/langgraph";
import { buildNdrGraph } from "../../src/agents/ndrGraph/graph.js";
import { InMemoryBrandRepository } from "../../src/repositories/BrandRepository.js";
import { InMemoryConversationRepository } from "../../src/repositories/InMemoryConversationRepository.js";
import { ConversationService, type TmsGateway } from "../../src/services/conversation/ConversationService.js";
import type { NdrEvent, ReasonCode, Shipment } from "../../src/services/tms/types.js";
import { HybridInterpreter } from "../../src/services/understanding/HybridInterpreter.js";
import type { Interpreter } from "../../src/services/understanding/types.js";
import { SecretBox } from "../../src/utils/crypto.js";

/** A Monday, so "today" to "3 days ahead" contains no Sunday. */
export const TEST_NOW = Date.parse("2026-12-21T04:00:00Z");

/** Records writes and applies them to one in-memory shipment. */
export class FakeTms implements TmsGateway {
  readonly writes: { operation: string; body: Record<string, string>; key: string }[] = [];
  private shipment: Shipment;

  constructor(readonly ndr: NdrEvent) {
    this.shipment = {
      awb: ndr.awb, status: "NDR", payment_mode: "COD", address: { ...ndr.address },
      next_attempt: null, opted_out: false,
    };
  }

  async getNdrByAwb() {
    return this.ndr;
  }

  async getShipment() {
    return structuredClone(this.shipment);
  }

  async checkPincode(pincode: string) {
    return { pincode, valid: /^\d{6}$/.test(pincode), serviceable: /^\d{6}$/.test(pincode) && pincode !== "999999" };
  }

  async write(_awb: string, operation: string, body: unknown, key: string) {
    this.writes.push({ operation, body: body as Record<string, string>, key });
    if (operation === "reattempt") this.shipment.next_attempt = body as Shipment["next_attempt"];
    if (operation === "address") this.shipment.address = body as Shipment["address"];
    if (operation === "payment-mode") {
      this.shipment.payment_mode = "PREPAID_PENDING";
      this.shipment.payment_link = "https://pay.example/x";
    }
    if (operation === "rto") this.shipment.status = "RTO_CONFIRMED";
    if (operation === "opt-out") this.shipment.opted_out = true;
    return structuredClone(this.shipment);
  }
}

/** A complete NDR event with the given details. */
export function fakeNdr(reason: ReasonCode, language: string | null = null, city = "Pune", brand = "Plum"): NdrEvent {
  return {
    ndr_id: "N1", awb: "AWB1", brand, reason_code: reason, courier_remark: "", attempt_no: 1,
    attempted_at: new Date(TEST_NOW).toISOString(), payment_mode: "COD", cod_amount: 500,
    customer: { name: "Asha Rao", phone: "9000012345", preferred_language: language },
    address: { line1: "1 Old Road", city, pincode: "411001" }, items: [],
  };
}

/** A service wired to a fake TMS; defaults to rules-only understanding. */
export function buildAgent(tms: FakeTms, interpreter: Interpreter = new HybridInterpreter(), now = () => TEST_NOW) {
  const repository = new InMemoryConversationRepository();
  const brands = new InMemoryBrandRepository();
  const service = new ConversationService({
    repository,
    brands,
    graph: buildNdrGraph(interpreter, new MemorySaver()),
    tmsFor: () => tms,
    secrets: new SecretBox("test"),
    now,
  });
  return { service, repository, brands };
}
