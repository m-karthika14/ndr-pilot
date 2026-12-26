/**
 * @file Entry point and composition root: the only place that chooses concrete
 * implementations and wires them together.
 *
 * Connected to: config, `app`, the repositories, the TMS client registry, the
 * agent graph, `ConversationService`, `ReminderService` and `NdrPoller`.
 */
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { MemorySaver, type BaseCheckpointSaver } from "@langchain/langgraph";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";
import mongoose from "mongoose";
import { buildNdrGraph } from "./agents/ndrGraph/graph.js";
import { createApp } from "./app.js";
import { createRealtime } from "./realtime/socket.js";
import { OperatorAuth } from "./services/ops/auth.js";
import { loadConfig } from "./config/env.js";
import { InMemoryCostRepository, MongoCostRepository, type CostRepository } from "./repositories/CostRepository.js";
import { InMemoryBrandRepository, MongoBrandRepository, type BrandRepository } from "./repositories/BrandRepository.js";
import type { ConversationRepository } from "./repositories/ConversationRepository.js";
import { InMemoryConversationRepository } from "./repositories/InMemoryConversationRepository.js";
import { InMemoryNdrRepository } from "./repositories/InMemoryNdrRepository.js";
import { MongoConversationRepository } from "./repositories/MongoConversationRepository.js";
import { MongoNdrRepository } from "./repositories/MongoNdrRepository.js";
import type { NdrRepository } from "./repositories/NdrRepository.js";
import { ChatService } from "./services/chat/ChatService.js";
import { ConversationService } from "./services/conversation/ConversationService.js";
import { OutreachService } from "./services/conversation/OutreachService.js";
import { ReminderService } from "./services/conversation/ReminderService.js";
import { NdrIngestionService } from "./services/ndr/NdrIngestionService.js";
import { NdrPoller } from "./services/ndr/NdrPoller.js";
import { TmsClientRegistry } from "./services/tms/TmsClientRegistry.js";
import { GroqInterpreter } from "./services/understanding/GroqInterpreter.js";
import { HybridInterpreter } from "./services/understanding/HybridInterpreter.js";
import { SecretBox } from "./utils/crypto.js";
import { createLogger } from "./utils/logger.js";

const config = loadConfig();
const logger = createLogger();

let ndrRepository: NdrRepository = new InMemoryNdrRepository();
let conversationRepository: ConversationRepository = new InMemoryConversationRepository();
let checkpointer: BaseCheckpointSaver = new MemorySaver();
let costs: CostRepository = new InMemoryCostRepository();
let brands: BrandRepository = new InMemoryBrandRepository();
if (config.MONGODB_URI) {
  await mongoose.connect(config.MONGODB_URI, { dbName: config.MONGODB_DB });
  ndrRepository = new MongoNdrRepository();
  conversationRepository = new MongoConversationRepository();
  costs = new MongoCostRepository();
  brands = new MongoBrandRepository();
  // Mongoose ships its own copy of the driver types, hence the cast.
  checkpointer = new MongoDBSaver({ client: mongoose.connection.getClient() as never, dbName: config.MONGODB_DB });
} else {
  logger.warn("MONGODB_URI is empty: using the in-memory store");
}

const registry = new TmsClientRegistry(config.TMS_BASE_URL, logger);
const llm = new GroqInterpreter(config.GROQ_API_KEY, undefined, (usage) => {
  logger.info(usage, "llm usage");
  void costs.add(usage).catch(() => logger.warn("could not save cost record"));
});
if (!config.ENCRYPTION_KEY) logger.warn("ENCRYPTION_KEY is empty: stored conversations will not survive a restart");

const secret = config.ENCRYPTION_KEY || randomBytes(32).toString("hex");
const auth = new OperatorAuth(config.OPS_PASSWORD, secret);
const server = createServer();
// `chat` is created below; sockets only connect after start-up has finished.
const notify = createRealtime(server, auth, async (token) => (await chat.find(token)).id);

const conversations = new ConversationService({
  repository: conversationRepository,
  graph: buildNdrGraph(new HybridInterpreter(llm), checkpointer),
  tmsFor: (apiKey) => registry.forKey(apiKey),
  secrets: new SecretBox(secret),
  onChange: notify,
  brands,
  retryDelayMs: config.WRITE_RETRY_AFTER_SECONDS * 1000,
});
const chat = new ChatService(conversationRepository, ndrRepository, conversations, config.TMS_API_KEY);
new ReminderService(
  conversationRepository,
  conversations,
  config.REMINDER_AFTER_SECONDS * 1000,
  Date.now,
  config.NO_RESPONSE_AFTER_SECONDS * 1000,
).start();

const app = createApp({
  ops: { auth, conversations, repository: conversationRepository, events: ndrRepository, chat,
    brands,
    costs,
    costSettings: { usdToInr: config.USD_TO_INR, hostingInrPerMonth: config.HOSTING_INR_PER_MONTH },
  },
  conversations: config.ENABLE_EVAL_HOOKS ? conversations : undefined,
  logger,
  clientDir: resolve(import.meta.dirname, "../../client/dist"),
});
// Socket.IO already listens on this server and handles its own path.
server.on("request", (req, res) => {
  if (!req.url?.startsWith("/socket.io/")) app(req, res);
});
server.listen(config.PORT, () => logger.info({ port: config.PORT }, "server started"));

if (config.TMS_API_KEY) {
  const ingestion = new NdrIngestionService(registry.forKey(config.TMS_API_KEY), ndrRepository);
  const outreach = new OutreachService(ndrRepository, conversationRepository, conversations, config.TMS_API_KEY, config.AUTO_OUTREACH_LIMIT);
  new NdrPoller(ingestion, config.NDR_POLL_INTERVAL_SECONDS * 1000, logger, () => outreach.run()).start();
}
