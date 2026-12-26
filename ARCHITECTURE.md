# Architecture

This describes what is built. Planned parts are marked as such.

## Module map (module 1: TMS integration)

```mermaid
flowchart TD
  server[server.ts<br/>composition root] --> env[config/env.ts]
  server --> app[app.ts]
  server --> poller[NdrPoller]
  app --> routes[routes/ndrRoutes]
  routes --> mask[utils/mask]
  routes --> repo[(NdrRepository<br/>in-memory or Mongo)]
  poller --> ingest[NdrIngestionService]
  ingest --> repo
  ingest --> client[TmsClient]
  actions[TmsActionService<br/>write-backs] --> client
  actions --> spec[actions.ts]
  registry[TmsClientRegistry<br/>one client per API key] --> client
  client --> http[TmsHttpClient]
  http --> limiter[RateLimiter]
  http --> tms{{TMS sandbox}}
```

## Conversation agent (module 2)

```mermaid
flowchart LR
  hooks[routes/evalRoutes] --> svc[ConversationService]
  timer[ReminderService] --> svc
  svc --> repo[(ConversationRepository)]
  svc --> agent
  subgraph agent [LangGraph, one run per message]
    u[understand] --> p[checkPincode] --> d[decide] --> a[act] --> r[respond]
    d --> r
  end
  u --> hybrid[HybridInterpreter] --> rules[rules + addressParser]
  hybrid -->|only if unclear, masked| groq[GroqInterpreter]
  d --> engine[recovery/engine]
  a --> actions[TmsActionService]
  r --> templates
```

| File | Job |
|---|---|
| `agents/ndrGraph/graph.ts` | The workflow and its state |
| `services/conversation/ConversationService.ts` | Start, receive, timeline, STOP list, per-conversation lock |
| `services/conversation/ReminderService.ts` | One reminder, then hand-over, then close after 24 hours of silence |
| `services/conversation/templates.ts` | All customer-facing text in four languages |
| `services/recovery/engine.ts` | Business rules; no I/O |
| `services/understanding/*` | Rules, address parser, language detection, Groq |
| `services/safety/pii.ts` | Masking before the LLM |
| `repositories/*Conversation*`, `models/ConversationModel.ts` | Conversations, messages, timeline, suppressions |
| `routes/evalRoutes.ts` | The two required test hooks |
| `utils/crypto.ts`, `utils/dates.ts` | Key encryption and hashing; IST dates |

Design choices:
- The LLM only classifies. It never writes customer text or picks a write, so it cannot promise anything.
- Rules run first: faster, free, private, and the Groq free tier allows only 100 requests a day per model.
- Graph memory is checkpointed per conversation; API keys are passed per run and never checkpointed.

## Operations console (module 3)

One Render service: Express serves the API, Socket.IO and the built React app.

```mermaid
flowchart LR
  poller[NdrPoller] --> outreach[OutreachService] --> svc[ConversationService]
  ui[client/ React console] -->|/api/ops| ops[routes/opsRoutes] --> svc
  ops --> auth[OperatorAuth]
  ops --> metrics[metrics + views]
  svc -->|changed id| socket[realtime/socket] -->|Socket.IO| ui
```

| File | Job |
|---|---|
| `server/src/services/conversation/OutreachService.ts` | Starts chats for new NDRs, up to a cap |
| `server/src/routes/opsRoutes.ts` | Login, list, detail, takeover, reply, metrics |
| `server/src/services/ops/` | Token auth, metric definitions, safe views |
| `server/src/realtime/socket.ts` | Live "something changed" events |
| `client/src/App.tsx` | Routes |
| `client/src/components/Layout.tsx` | Sidebar and page frame |
| `client/src/components/charts.tsx` | Bar and column charts, no chart library |
| `client/src/components/ConversationTable.tsx`, `ui.tsx` | Shared table, cards and badges |
| `client/src/pages/Dashboard.tsx` | Headline numbers and charts |
| `client/src/pages/Conversations.tsx`, `Attention.tsx`, `Deliveries.tsx` | Sidebar sections |
| `client/src/pages/ConversationDetails.tsx` | Chat, timeline, takeover |
| `client/src/api.ts`, `hooks.ts` | Server calls and live reload |

Trade-off: one shared operator password is enough for a pilot demo; real use needs
per-user accounts.

## Customer chat (module 4)

```mermaid
flowchart LR
  home[Home page] -->|POST /api/demo/conversations| chat[ChatService]
  page["/chat/:token"] -->|/api/chat/:token| chat --> svc[ConversationService]
  svc -->|changed id| socket[realtime/socket] -->|only this chat| page
```

| File | Job |
|---|---|
| `server/src/services/chat/ChatService.ts` | Link tokens (hashed, 7-day expiry, revocable) and demo launcher |
| `server/src/routes/chatRoutes.ts` | Public chat API |
| `client/src/pages/Home.tsx` | Landing page |
| `client/src/pages/CustomerChat.tsx` | The customer's chat screen |
| `client/src/pages/ShipmentDetails.tsx` | `/ops/shipments/:awb` |

Trade-off: anyone with a chat link can read and answer that chat, as with an SMS
link; the token is unguessable and expires.

## Brand rules, cost and voice (module 5)

```mermaid
flowchart LR
  brands[(brandConfigs)] --> svc[ConversationService] --> engine[recovery/engine<br/>refuses blocked actions]
  groq[GroqInterpreter] --> costs[(costRecords)] --> cost[ops/cost.ts] --> dash[Dashboard]
  reminder[ReminderService] -->|second silence| queue[voice call queued] --> page[chat page: VoiceCall]
  page -->|spoken text, same API| svc
```

| File | Job |
|---|---|
| `server/src/services/brand/BrandConfig.ts` | Tone, actions, languages, voice on/off |
| `server/src/repositories/BrandRepository.ts` | `brandConfigs` storage |
| `server/src/repositories/CostRepository.ts` | `costRecords` storage |
| `server/src/services/ops/cost.ts` | Cost per rescue |
| `client/src/pages/Brands.tsx` | Brand settings screen |
| `client/src/components/VoiceCall.tsx` | Speaks and listens in the browser |

The console shows an English line under each message: the same template rendered
in English for replies, and `understanding/describe.ts` for customer messages. No
translation service is used.

Limitation: Chrome's speech recognition sends call audio to Google, so PII masking
does not cover voice.

Trade-off: the voice call uses the browser's speech engine. It is free and reuses
every safety rule, but it does not ring a phone, and the browser vendor processes
the audio. A real rollout would put a telephony provider behind the same service
methods.

## What each file does (all under `server/src`)

| File | Job | Used by |
|---|---|---|
| `server.ts` | Picks implementations and starts everything | entry point |
| `app.ts` | Builds the Express app | `server.ts` |
| `config/env.ts` | Validates environment variables | `server.ts`, smoke script |
| `utils/clock.ts` | Time, replaceable in tests | limiter, HTTP client |
| `utils/logger.ts` | Logging with redaction | server, HTTP client, poller |
| `utils/mask.ts` | Masks customer data in responses | routes |
| `services/tms/types.ts` | TMS data shapes | TMS layer, repositories |
| `services/tms/errors.ts` | "Refused" versus "unknown outcome" | HTTP client, write service |
| `services/tms/RateLimiter.ts` | 30/min per key, live calls first | HTTP client, registry |
| `services/tms/TmsHttpClient.ts` | Auth, timeouts, retries, backoff | `TmsClient` |
| `services/tms/TmsClient.ts` | One method per endpoint | ingestion, write service |
| `services/tms/TmsClientRegistry.ts` | One client and limiter per API key | `server.ts`, smoke script |
| `services/tms/actions.ts` | Each write: endpoint, body, "already done?" | write service |
| `services/tms/TmsActionService.ts` | At-most-once write-backs | agent graph |
| `services/ndr/NdrIngestionService.ts` | Pages through open NDRs | poller |
| `services/ndr/NdrPoller.ts` | Timer around ingestion | `server.ts` |
| `repositories/NdrRepository.ts` | Storage contract | ingestion, routes |
| `repositories/InMemoryNdrRepository.ts` | Store without a database | `server.ts`, tests |
| `repositories/MongoNdrRepository.ts` | MongoDB store | `server.ts` |
| `models/NdrEventModel.ts` | Mongoose schema | Mongo repository |
| `routes/ndrRoutes.ts` | `GET /api/ops/ndr`, masked | `opsRoutes` |

## Sandbox behaviour observed

- Connections are often reset, so network errors are retried like 5xx (8 attempts).
- It accepts a re-attempt on a shipment already marked `RTO_CONFIRMED`, so `TmsActionService` blocks that.
- Prepaid sets `PREPAID_PENDING` and returns a `payment_link`.
- A bad date returns `422 BAD_DATE`; an unserved pincode returns `422 NOT_SERVICEABLE`.

## Data model

```mermaid
erDiagram
  NDR_EVENT ||--o{ CONVERSATION : "awb"
  BRAND_CONFIG ||--o{ CONVERSATION : "brand"
  SUPPRESSION ||--o{ CONVERSATION : "tenant and phone hash"
  CONVERSATION ||--o{ MESSAGE : contains
  CONVERSATION ||--o{ TIMELINE_EVENT : contains
  CONVERSATION ||--o| PENDING_WRITE : "may hold"
  CONVERSATION {
    string id PK
    string source "auto, eval or demo"
    string awb
    string brand
    string reasonCode
    string city
    string customerName
    string phoneHash
    string sealedTmsKey "AES-256-GCM"
    string language "en, hinglish, hi, ta"
    string status
    boolean humanTakeover
    string outcome "action verified in the TMS"
    string chatTokenHash
    date chatExpiresAt
    date reminderSentAt
    object voice "queuedAt, startedAt, endedAt"
    date createdAt
    date updatedAt
    date resolvedAt
  }
  MESSAGE {
    string from "agent, customer, operator"
    string text
    date at
    string channel "voice, if spoken"
    string english "console only"
  }
  TIMELINE_EVENT {
    date at
    string event
    string detail
  }
  PENDING_WRITE {
    object action
    string actionId "same idempotency key"
    int retries
    date nextAt
  }
  NDR_EVENT {
    string ndr_id PK
    string awb
    string brand
    string reason_code
    string courier_remark
    int attempt_no
    date attempted_at
    string payment_mode
    number cod_amount
    object customer
    object address
    object items
    string status
  }
  BRAND_CONFIG {
    string brand PK
    string tone
    array allowedActions
    array languages
    boolean voiceEnabled
  }
  SUPPRESSION {
    string key PK "hash of tenant key and phone hash"
  }
```

Messages, timeline and pending write are embedded in the conversation document.
`costRecords` (model, prompt tokens, completion tokens) stands alone. The LangGraph
checkpoint collections hold the agent's memory per conversation: status, proposed
action, date, slot, address parts and the unclear, stop and dispute flags. The TMS
remains the source of truth for shipments.

## Trade-offs

- The rate limiter lives in memory: fine for one server instance, not for several.
- Without `MONGODB_URI` data is lost on restart.
- The write service reads before writing: one extra request against the limit, in exchange for not double-booking.

## Unconfirmed changes

If every write attempt fails, the change is stored on the conversation and retried
by `ReminderService` at most 3 times, 5 minutes apart, with the same idempotency
key and a read of the shipment first. A new instruction from the customer, a human
takeover, a passed date or a changed brand rule cancels it.

## Rescue Lab (simulation)

```mermaid
flowchart LR
  page[RescueLab page] --> api[POST /api/ops/lab/run] --> lab[RescueLab]
  lab -->|one per scenario| svc[ConversationService]
  svc --> agent[same agent graph]
  svc --> sim[(SimulatedTms)]
  svc --> mem[(in-memory storage)]
  lab -.read only.-> events[(NDR events, brand rules)]
```

| File | What it does |
|---|---|
| `server/src/services/lab/SimulatedTms.ts` | One shipment in memory; can lose a response, be down or reject |
| `server/src/services/lab/RescueLab.ts` | Runs up to three scripts and records each graph node and write |
| `server/src/routes/labRoutes.ts` | Lists real cases (no phone numbers) and runs them |
| `client/src/pages/RescueLab.tsx` | Three futures side by side, replayed step by step |

The live agent is unchanged: it already receives its TMS, storage, clock and brand
rules from outside, so the lab passes in throwaway ones. The lab is given no TMS
client, conversation store or API key. It is a dry run of our rules, not a
prediction of what a customer will do.
