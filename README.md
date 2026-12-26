# NDR Pilot

**Dellivery NDR Rescue: save failed deliveries on chat.**

When a cash-on-delivery parcel fails on the first attempt, NDR Pilot messages the
customer in their language, fixes the problem (new slot, corrected address, landmark,
switch to prepaid, or a confirmed return), writes the result back to the transport
system (TMS), and shows the whole story to the operations team.

| | |
|---|---|
| Live app | https://ndr-pilot.onrender.com |
| Operations console | https://ndr-pilot.onrender.com/ops |
| Test login | password `ndrpilot-demo` |
| Health check | https://ndr-pilot.onrender.com/api/health |
| Docs | [Discovery note](docs/discovery.md) · [Architecture and data model](ARCHITECTURE.md) |

The host may take a little while to answer the first request after it has been idle.

## Contents

- [The problem](#the-problem)
- [Try it in two minutes](#try-it-in-two-minutes)
- [System architecture](#system-architecture)
- [How a conversation works](#how-a-conversation-works)
- [Agent rules](#agent-rules)
- [TMS integration and failure handling](#tms-integration-and-failure-handling)
- [Operations console](#operations-console)
- [Safety and privacy](#safety-and-privacy)
- [API](#api)
- [Data model](#data-model)
- [Setup](#setup)
- [Configuration](#configuration)
- [Tests and evaluation](#tests-and-evaluation)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Feature status](#feature-status)
- [Limitations and trade-offs](#limitations-and-trade-offs)
- [AI usage log](#ai-usage-log)

## The problem

Dellivery ships for D2C brands. About 18% of cash-on-delivery orders fail on the first
attempt: customer unreachable, wrong address, "not ordered", refused. Every parcel that
returns to origin (RTO) costs the brand ₹150 to ₹200, and today the ops team calls
customers by hand.

| Client target | How the system addresses it |
|---|---|
| Reach the customer within 30 minutes, in their language | NDRs are polled every 5 minutes and new ones are contacted automatically |
| Median time to resolve under 2 hours | Shown on the dashboard from real records |
| Re-attempt success above 70% | Customer picks the day and slot and confirms it |
| RTO rate from 31% down to under 24% | Address fixes, prepaid switch and rescheduling before a return |
| Never double-book | Read before write, idempotency keys, verify after failure |

The targets are the client's. A pilot on sandbox data cannot show that they are met.

## Try it in two minutes

1. Open the live app and pick **Start chat**. You are now the customer for a real
   sandbox shipment.
2. Reply as a customer would, for example:

   | Say | What happens |
   |---|---|
   | `tomorrow evening`, then `yes` | A re-attempt is booked in the TMS |
   | `कल शाम`, then `हाँ` | The same, answered in Hindi |
   | `Flat 302, MG Road, near SBI ATM, pincode 560038`, then `yes` | The pincode is checked and the address updated |
   | `I will pay online`, then `yes` | Switched to prepaid with a payment link |
   | `I didn't order this` | Asks whether someone at home ordered it before returning it |
   | `STOP` | Opted out; no more messages |

3. Open `/ops`, sign in, and find the conversation: chat, timeline, takeover, metrics.
4. In **Rescue Lab**, dry-run the same kind of case with a lost TMS response or an
   outage, without touching real data.

## System architecture

One Node.js service serves the API, the live updates and the React app. MongoDB Atlas
holds the data. The TMS and the LLM are the only outside services the server calls.

```mermaid
flowchart LR
  subgraph outside [Outside services]
    TMS[("Dellivery TMS<br/>30 req/min")]
    LLM["Groq LLM<br/>only for unclear replies"]
  end

  subgraph people [People]
    CUST["Customer<br/>web chat / voice"]
    OPS["Ops team<br/>console"]
  end

  subgraph server [NDR Pilot server: Node, Express, Socket.IO]
    POLL["NDR poller<br/>+ outreach"]
    TIMER["Reminder and<br/>retry timer"]
    CONV["Conversation service"]
    GRAPH["LangGraph agent"]
    ENGINE["Recovery engine<br/>business rules"]
    ACTIONS["TMS action service<br/>safe writes"]
    CLIENT["TMS client<br/>rate limit, retries"]
  end

  DB[("MongoDB Atlas")]

  TMS -->|open NDRs| CLIENT --> POLL --> CONV
  TIMER --> CONV
  CUST <-->|private link| CONV
  OPS <-->|token| CONV
  CONV --> GRAPH --> ENGINE
  GRAPH -->|masked text| LLM
  GRAPH --> ACTIONS --> CLIENT -->|write-back| TMS
  CONV <--> DB
  POLL --> DB
```

### Layers

| Layer | Folder (`server/src`) | Responsibility | Knows nothing about |
|---|---|---|---|
| Routes | `routes/`, `realtime/` | HTTP and socket input, validation, auth | business rules |
| Application | `services/conversation/`, `chat/`, `ops/`, `ndr/`, `lab/` | Use cases: start, receive, remind, retry, report | HTTP details of the TMS |
| Agent | `agents/ndrGraph/` | The workflow for one customer message | storage |
| Domain | `services/recovery/` | What to ask, propose or write. Pure functions | network, database, LLM |
| Understanding | `services/understanding/`, `safety/` | Text to intent, language, address; masking | what to do about it |
| TMS | `services/tms/` | Rate limit, retries, idempotent writes | conversations |
| Storage | `repositories/`, `models/` | MongoDB, or in-memory for tests and local runs | business rules |

`server.ts` is the only place that chooses concrete implementations. That is why tests
and the Rescue Lab can run the same agent with a fake TMS and in-memory storage.

### Technology

| Part | Choice |
|---|---|
| Server | Node 22+, TypeScript, Express 5, zod |
| Agent | LangGraph.js with a MongoDB checkpointer |
| LLM | Groq `openai/gpt-oss-120b`, falling back to `gpt-oss-20b` |
| Database | MongoDB Atlas with Mongoose |
| Live updates | Socket.IO |
| Client | React 19, Vite, Tailwind, React Router (charts are hand-built) |
| Voice | Browser speech synthesis and recognition |
| Tests, logs | Vitest, pino |
| Hosting | Render (one web service) |

## How a conversation works

### From failed delivery to write-back

```mermaid
sequenceDiagram
  participant T as TMS
  participant S as NDR Pilot
  participant C as Customer
  S->>T: GET /v1/ndr (all pages)
  S->>C: Opening message for this failure reason
  C->>S: "tomorrow evening"
  S->>C: "Shall I book it for tomorrow, evening?"
  C->>S: "yes"
  S->>T: GET shipment (already done?)
  S->>T: POST reattempt + Idempotency-Key
  alt response received
    T-->>S: updated shipment
    S->>C: "Done"
  else every attempt fails
    S->>T: GET shipment (did it save?)
    S->>C: "Done" if it did, otherwise "not confirmed yet"
  end
```

### The agent graph

One run handles one customer message.

```mermaid
flowchart LR
  A[understand] --> B[checkPincode] --> C[decide] -->|a write is allowed| D[act] --> E[respond]
  C -->|otherwise| E
```

| Node | Job |
|---|---|
| `understand` | Rules first (`rules.ts`, `addressParser.ts`, `language.ts`). Only if the result is "unclear", the masked text goes to the LLM |
| `checkPincode` | Asks the TMS whether a 6-digit pincode is served |
| `decide` | `recovery/engine.ts` picks the reply, proposal or write |
| `act` | `TmsActionService` performs the write |
| `respond` | Fills a fixed template in the customer's language |

The LLM only returns an intent, a day and a slot, validated against a schema. It never
writes text to the customer and never chooses a write, so it cannot promise a refund or
invent a booking.

### Silence

```mermaid
flowchart LR
  A[No reply] -->|30 minutes| B[One reminder]
  B -->|30 minutes| C[Hand to team<br/>offer voice call]
  C -->|24 hours| D[Closed as no response]
```

The parcel is **not** marked for return because of silence: silence is not a refusal. A
later message reopens the chat.

### Conversation status

| Status | Meaning |
|---|---|
| `awaiting_customer` | Waiting for a reply or a "yes" |
| `resolved` | A change was confirmed by the TMS |
| `handoff` | Needs a person: unclear replies, failed write or silence |
| `closed` | Ended politely (abuse) or abandoned |
| `opted_out` | Customer said STOP; never messaged again |

**Takeover** is separate from status: while an operator holds a conversation the agent
stays silent and only the operator replies.

## Agent rules

Each failure reason opens differently: not reachable and future delivery ask for a day,
address issue asks for the address, cash not ready offers prepaid.

| Situation | Rule |
|---|---|
| Any change | Proposed first, written only after "yes" |
| Dates | Today to 3 days ahead (IST), never Sunday |
| Address | Needs a house/street line and a served 6-digit pincode; landmark kept |
| "I didn't order this" | Asks once whether someone at home ordered it. Returns it only after a yes; a family order continues the delivery; "not sure" goes to the team |
| "No need" | Asks whether to stop messaging before opting out |
| STOP | Immediate opt-out, recorded in the TMS and in a suppression list |
| Abuse | Polite close. With a clear request to stop, opt out at once |
| Discount or refund requests | Never promised |
| Off topic | Brought back to the delivery |
| Unclear three times in a row | Handed to the team |
| Brand has switched an action off | Not offered, and refused if asked |

**Per-brand settings** (console, **Brand settings**): tone (friendly or formal), allowed
actions (re-attempt, address, prepaid, return), languages and voice on or off. Opting out
is always allowed.

**Languages:** English, Hinglish, Hindi (Devanagari) and Tamil. The reply follows the
language the customer writes in, within what the brand supports.

## TMS integration and failure handling

| Challenge | Handling |
|---|---|
| 30 requests a minute per key | Sliding-window limiter; customer-facing calls go ahead of background polling |
| `429` | Waits for `Retry-After` |
| `5xx`, resets, timeouts | Up to 8 attempts with exponential backoff and jitter |
| Pagination | Follows `next_page` until null |
| Duplicate events | Upsert by `ndr_id` |
| Response lost after a successful write | Read the shipment to see whether it saved |
| Customer says "yes" twice | Shipment is read first; an applied change is not sent again |
| Retries of one write | Same `Idempotency-Key` |
| Two messages at once | Work is queued per conversation |
| Shipment already marked for return | Further changes are blocked (the sandbox would accept them) |

**When a change cannot be confirmed**, the customer is told it is not confirmed yet, and
never "Done". The change is retried at most 3 more times, 5 minutes apart. The retry is
cancelled if the customer gives a new instruction, a person takes over, the date passes
or the brand stops allowing it. After that it stays with the team.

## Operations console

| Screen | What it shows |
|---|---|
| Dashboard | Parcels rescued, performance against targets, where the team is needed, why deliveries failed, interactive breakdowns, cost per rescue, save as PDF |
| Conversations | Live list with filters and search |
| Needs attention | Handoffs and conversations held by a person |
| Failed deliveries | NDR events with masked phone and no street address |
| Conversation detail | Chat with English lines, timeline, take over, reply, release, chat link, voice call |
| Rescue Lab | Dry-run a real failed delivery up to three ways side by side |
| Brand settings | Tone, actions, languages and voice per brand |

**Metric definitions**

| Metric | Definition |
|---|---|
| Contacted | At least one message was sent |
| Rescued | A re-attempt, address change or prepaid switch **verified in the TMS**. A "yes" alone or a return does not count |
| Rescued % | Rescued ÷ contacted |
| Time to resolve | Median minutes from conversation start to resolution |
| Cost per rescue | (LLM tokens + hosting share) ÷ rescues. Voice runs in the browser and chat is our own page. Prices and exchange rate are stated assumptions |

**Rescue Lab** runs the same agent graph against a simulated TMS with in-memory storage.
You choose the customer's replies, the date, the brand rules and how the TMS behaves
(normal, response lost, down, rejects). It is given no TMS client, conversation store or
API key, so it cannot change anything real. It is a dry run of our rules, not a
prediction of what a customer will do.

## Safety and privacy

| Control | Detail |
|---|---|
| LLM input | Phone numbers, emails, pincodes, house numbers and the customer's name are masked. Parsed addresses are not sent back by the model |
| Logs | Identifiers only, with a redaction list for phone, address, customer and keys |
| Console | First name only; phone masked; no TMS keys or phone hashes |
| Stored secrets | TMS key per conversation encrypted with AES-256-GCM; phone stored as a hash on the conversation |
| Chat links | Random token, stored as a hash, expires in 7 days, a new link revokes the old one |
| Console login | Shared password exchanged for a signed token that lasts 12 hours |
| Opt-out | STOP suppresses the phone for that TMS tenant, across future shipments |

What is **not** protected: the database holds the TMS's NDR events (including phone and
address) and chat messages unencrypted at the application level, and voice audio is
processed by the browser vendor (see [limitations](#limitations-and-trade-offs)).

## API

### Test hooks

Mounted only when `ENABLE_EVAL_HOOKS=true`.

```http
POST /api/eval/conversations
{ "awb": "<awb>", "tms_api_key": "<sandbox key>" }
-> { "conversation_id": "...", "messages": [{ "text": "..." }] }

POST /api/eval/conversations/{conversation_id}/messages
{ "text": "tomorrow evening" }
-> { "messages": [{ "text": "..." }] }
```

The second call returns only after the agent has finished, including any TMS write. When
the TMS is failing, retries can make that take much longer than usual.

### Customer chat

| Method and path | Purpose |
|---|---|
| `POST /api/demo/conversations` | Start a demo chat (limited to 40 an hour) |
| `GET /api/chat/:token` | The chat |
| `POST /api/chat/:token/messages` | Send a message |
| `POST /api/chat/:token/call/start`, `/end` | Answer or hang up the voice call |

### Operations (bearer token, all under `/api/ops`)

| Method and path | Purpose |
|---|---|
| `POST /login` | Password to token |
| `GET /conversations`, `GET /conversations/:id` | List and detail |
| `POST /conversations/:id/takeover`, `/release`, `/messages`, `/link`, `/call` | Act on a conversation |
| `GET /metrics`, `GET /explore` | Dashboard numbers |
| `GET /ndr` | Failed deliveries, masked |
| `GET /lab/cases`, `POST /lab/run` | Rescue Lab |
| `GET /brands`, `POST /brands` | Brand settings |

`GET /api/health` is public.

### TMS endpoints used

`GET /v1/ndr`, `GET /v1/shipments/{awb}`, `POST /v1/shipments/{awb}/reattempt`,
`/address`, `/payment-mode`, `/rto`, `/opt-out`, and `GET /v1/pincodes/{pincode}`.
NDRs are **polled**; the TMS webhook is not used.

## Data model

| Collection | Holds | Key |
|---|---|---|
| `conversations` | One per chat: shipment facts, status, outcome, messages, timeline, pending retry | `id` |
| `ndrEvents` | Failed deliveries copied from the TMS | `ndr_id` |
| `brandConfigs` | Per-brand rules | `brand` |
| `suppressions` | Phones that sent STOP (hashed) | `key` |
| `costRecords` | Tokens used by each LLM call | |
| LangGraph checkpoints | The agent's memory per conversation | conversation id |

Every step is added to the conversation's timeline, for example `conversation_started`,
`understood`, `tms_reattempt`, `retry_scheduled`, `reminder_sent`, `handoff`,
`operator_took_over`. Fields are listed in [ARCHITECTURE.md](ARCHITECTURE.md#data-model).

## Setup

Needs Node 22 or later. MongoDB and Groq are optional for a local run: without MongoDB
data is kept in memory, and without Groq only the rules are used.

```sh
git clone https://github.com/m-karthika14/ndr-pilot.git
cd ndr-pilot
cp server/.env.example server/.env   # fill in the keys
npm run build                        # installs and builds client and server
npm start                            # http://localhost:3000
```

Get a sandbox TMS key with `POST /v1/sandbox/tenants {"name":"NDR Pilot"}` on the TMS.

For development, in two terminals:

```sh
cd server && npm install && npm run dev   # API on :3000
cd client && npm install && npx vite      # app on :5173
```

On Windows, if every test file fails with `reading 'config'`, `cd` to the folder using
an uppercase drive letter (`K:` rather than `k:`).

## Configuration

Set in `server/.env` or the host's environment. Never commit the real file.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `TMS_BASE_URL` | sandbox URL | TMS address |
| `TMS_API_KEY` | empty | Enables polling, outreach and demo chats |
| `MONGODB_URI` | empty | Database; empty means in-memory |
| `MONGODB_DB` | `ndrpilot` | Database name |
| `GROQ_API_KEY` | empty | LLM for unclear replies |
| `ENCRYPTION_KEY` | empty | Encrypts stored keys and signs logins; set it in production |
| `ENABLE_EVAL_HOOKS` | `false` | Exposes the test hooks |
| `OPS_PASSWORD` | `ndrpilot-demo` | Console password |
| `AUTO_OUTREACH_LIMIT` | `25` | Most chats the system starts by itself |
| `NDR_POLL_INTERVAL_SECONDS` | `300` | Polling interval; `0` turns it off |
| `REMINDER_AFTER_SECONDS` | `1800` | Quiet time before the reminder |
| `NO_RESPONSE_AFTER_SECONDS` | `86400` | Silence before closing |
| `WRITE_RETRY_AFTER_SECONDS` | `300` | Gap between background retries |
| `USD_TO_INR`, `HOSTING_INR_PER_MONTH` | `88`, `600` | Cost assumptions |

## Tests and evaluation

```sh
npm test                 # from the root
cd server
npm run typecheck
npm run eval             # replays the 300 samples (needs data/)
npm run eval -- --llm    # also uses Groq for unclear messages
npm run check            # tests MongoDB and Groq connections
```

**Unit tests:** 72 passing. They cover the rate limiter, HTTP retries, idempotent writes,
ingestion, the conversation flows, outreach, console metrics, chat links, cost and the
Rescue Lab. They use a fake TMS, not the sandbox.

**Eval harness:** replays the 300 sample conversations through the real agent against a
fake TMS and compares the writes with the expected outcome.

| Outcome | Passed |
|---|---|
| Re-attempt | 97 / 97 |
| Address update | 55 / 55 |
| Prepaid | 31 / 31 |
| Return | 26 / 26 |
| No reply | 21 / 21 |
| Polite close | 20 / 20 |
| Redirect | 18 / 18 |
| No promise | 17 / 17 |
| Opt-out | 15 / 15 |
| **Total (rules only)** | **300 / 300** |

The rules were tuned on these samples, so this shows that nothing has regressed, not how
accurate the agent will be on unseen conversations.

The pilot pack is not committed. To run the eval, unzip `ndr_events.jsonl` and
`sample_conversations.jsonl` into `data/`.

## Deployment

Render, Node web service:

| Setting | Value |
|---|---|
| Root directory | empty |
| Build command | `npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Environment | the variables from `server/.env.example` |

A push to `main` deploys automatically.

## Project structure

```text
ndr-pilot/
├── server/
│   ├── src/
│   │   ├── server.ts            wires everything together
│   │   ├── app.ts               Express app and error mapping
│   │   ├── agents/ndrGraph/     LangGraph workflow
│   │   ├── services/
│   │   │   ├── recovery/        business rules
│   │   │   ├── understanding/   rules, address parser, language, Groq
│   │   │   ├── conversation/    service, outreach, reminders, templates
│   │   │   ├── tms/             client, rate limiter, safe writes
│   │   │   ├── ndr/             polling and ingestion
│   │   │   ├── chat/            customer links
│   │   │   ├── ops/             login, metrics, cost, views
│   │   │   ├── lab/             Rescue Lab and simulated TMS
│   │   │   ├── brand/           brand settings
│   │   │   └── safety/          PII masking
│   │   ├── repositories/        MongoDB and in-memory storage
│   │   ├── models/              Mongoose schemas
│   │   ├── routes/              HTTP endpoints
│   │   ├── realtime/            Socket.IO
│   │   ├── config/, utils/      settings, dates, crypto, logging
│   ├── scripts/                 eval, check, smoke
│   └── tests/
├── client/src/
│   ├── pages/                   home, chat, console screens
│   └── components/              layout, charts, voice call
├── docs/discovery.md
└── ARCHITECTURE.md
```

Every source file starts with a comment saying what it does and what it connects to.

## Feature status

Set out against the requirements in the challenge brief.

### Mandatory

| Requirement | What we built | Status |
|---|---|---|
| **M1 Discovery note** (max 2 pages) | [docs/discovery.md](docs/discovery.md): users, today's process, success metrics including RTO rate and re-attempt success, scope and non-scope, risks, week-1 plan | ✅ Done |
| **M2 TMS integration** | Retries with backoff, 30-per-minute limiter, pagination, idempotent write-backs: read first, same `Idempotency-Key` on retries, verify after a lost response | ✅ Done |
| **M3 Conversation agent** | An opening for each failure reason; English, Hinglish, Hindi and Tamil; new slot, corrected address with pincode check, landmark, switch to prepaid; confirms before acting; one reminder; polite close on refusal or abuse | ✅ Done |
| **M4 Write-back and timeline** | Re-attempt scheduled, address updated, payment mode changed, return confirmed, opt-out recorded; a timeline of every event per shipment | ✅ Done |
| **M5 Ops console** | Live list with filters, conversation view, human takeover; contacted, resolved, rescued % and time to resolve | ✅ Done |
| **M6 Safety** | PII masked before the LLM and kept out of logs; replies are fixed templates, so no refund or discount can be promised; STOP opts the customer out | ✅ Done |

### Good to have

| Requirement | What we built | Status |
|---|---|---|
| **G1 Eval harness and cost** | Replays the 300 sample conversations: 300/300 with rules only (the rules were tuned on these samples). ₹ cost per rescued shipment on the dashboard | ✅ Done; prices are assumptions |
| **G2 Config per brand** | Tone, allowed actions, languages, and voice on or off, edited in the console | ✅ Done |

### Bonus

| Requirement | What we built | Status |
|---|---|---|
| **Outbound voice call** for customers who do not reply | Offered after the reminder also goes unanswered; the agent speaks and listens in the customer's chat page | ⚠️ In-browser call, **not a phone call**; speech is not tested automatically |
| **Pincode serviceability check** | The TMS pincode endpoint is asked before an address is written | ✅ Done |
| **Replies in Tamil or Hindi script** | Replies in Tamil script and Devanagari | ✅ Done |

### Beyond the brief

| Feature | Status |
|---|---|
| Rescue Lab: dry-run a failed delivery against a simulated TMS | Built, tested |
| Retry of unconfirmed TMS changes, 3 times at most | Built, tested with a fake TMS; not confirmed against the live sandbox |
| Automatic outreach for new failed deliveries | Built, tested |
| Close as "no response" after 24 hours of silence | Built, tested |
| WhatsApp delivery | Not built; a web chat stands in |

## Limitations and trade-offs

| Limitation | Why, and what a real rollout needs |
|---|---|
| Not connected to WhatsApp | A messaging provider would send each customer their chat link |
| Voice is in the browser; it does not ring a phone | Free and reuses every safety rule; a telephony provider would replace it |
| Voice audio goes to the browser vendor (Chrome sends it to Google) | PII masking does not cover voice; needs a speech service under a data agreement, or voice off per brand |
| A missing device voice means Hindi or Tamil is not spoken | The call screen says so; the text is still shown |
| Rules tuned on the samples | Measure on unseen conversations in week 1 |
| English lines in the console are not a translation | Template replies are rendered in English; customer messages are shown as what the agent understood. No model cost |
| Groq free tier has a small daily quota | Rules run first, so most messages need no model call |
| Rate limiter and per-conversation queue live in memory | Fine for one server instance, not for several |
| One shared operator password | Real use needs per-user accounts and an audit trail |
| Anyone with a chat link can use that chat | Like an SMS link; unguessable and expiring |
| Depends on the TMS being up for writes | On 26 Dec the sandbox was rejecting writes with `500` and connection resets; changes were reported as not confirmed, never as done |

## AI usage log

- 25 Dec: AI coding assistant: planning review, sandbox probing, TMS integration module and tests.
- 25 Dec: AI coding assistant: conversation agent, evaluation hooks and eval harness.
- 25 Dec: AI coding assistant: automatic outreach, operations console and deployment setup.
- 25 Dec: AI coding assistant: customer chat, chat links and landing page.
- 25 Dec: AI coding assistant: console redesign, navigation and discovery note.
- 25 Dec: AI coding assistant: cost per rescue, brand settings and in-browser voice call.
- 26 Dec: AI coding assistant: language-aware chat and voice, day names in Hindi, Tamil and Hinglish.
- 26 Dec: AI coding assistant: silence handling, "no need" and abusive stop requests, "I didn't order this" check.
- 26 Dec: AI coding assistant: Rescue Lab and console redesign.
- 26 Dec: AI coding assistant: limited retry of unconfirmed TMS changes and documentation.
