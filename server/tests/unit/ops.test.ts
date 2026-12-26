/** @file Tests the ops API: login, takeover and metrics. */
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { InMemoryBrandRepository } from "../../src/repositories/BrandRepository.js";
import { InMemoryCostRepository } from "../../src/repositories/CostRepository.js";
import { InMemoryNdrRepository } from "../../src/repositories/InMemoryNdrRepository.js";
import { ChatService } from "../../src/services/chat/ChatService.js";
import { OperatorAuth } from "../../src/services/ops/auth.js";
import { buildAgent, FakeTms, fakeNdr } from "../helpers/agentHarness.js";

async function startServer() {
  const tms = new FakeTms(fakeNdr("CUSTOMER_NOT_REACHABLE"));
  const { service, repository } = buildAgent(tms);
  const auth = new OperatorAuth("secret-pass", "k");
  const events = new InMemoryNdrRepository();
  const chat = new ChatService(repository, events, service, "tms-key");
  const server = createApp({ ops: { auth, conversations: service, repository, events, chat, brands: new InMemoryBrandRepository(), costs: new InMemoryCostRepository(), costSettings: { usdToInr: 88, hostingInrPerMonth: 600 } } }).listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/ops`;
  const call = async (path: string, body?: unknown, token?: string) => {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: (await response.json()) as Record<string, any> };
  };
  return { server, call, service, tms, chat, events };
}

describe("ops API", () => {
  it("requires a login and hides secrets", async () => {
    const { server, call, service } = await startServer();
    await service.start("AWB1", "tms-key");
    expect((await call("/conversations")).status).toBe(401);
    expect((await call("/login", { password: "nope" })).status).toBe(401);
    const { token } = (await call("/login", { password: "secret-pass" })).body;
    const list = await call("/conversations", undefined, token);
    expect(list.body.total).toBe(1);
    expect(JSON.stringify(list.body)).not.toMatch(/sealedTmsKey|phoneHash|Rao/);
    server.close();
  });

  it("pauses the agent during takeover and counts a verified rescue", async () => {
    const { server, call, service, tms } = await startServer();
    const { id } = await service.start("AWB1", "tms-key");
    const { token } = (await call("/login", { password: "secret-pass" })).body;

    expect((await call(`/conversations/${id}/messages`, { text: "hi" }, token)).status).toBe(409);
    await call(`/conversations/${id}/takeover`, {}, token);
    expect(await service.receive(id, "tomorrow morning")).toEqual([]);
    expect((await call(`/conversations/${id}/messages`, { text: "I can help" }, token)).status).toBe(200);
    await call(`/conversations/${id}/release`, {}, token);

    await service.receive(id, "tomorrow morning");
    await service.receive(id, "yes");
    expect(tms.writes).toHaveLength(1);
    expect((await call("/metrics", undefined, token)).body).toMatchObject({ contacted: 1, rescued: 1, rescuedPercent: 100, byBrand: [{ key: "Plum", total: 1, rescued: 1 }] });
    // A brand filter narrows the other charts but not the brand chart itself.
    expect((await call("/explore?brand=Nobody", undefined, token)).body).toMatchObject({ total: 0, byStatus: [], byBrand: [{ key: "Plum" }] });
    server.close();
  });
});
