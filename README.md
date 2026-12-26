# NDR Pilot

AI-assisted recovery of failed deliveries (Dellivery NDR rescue).

- Live: https://ndr-pilot.onrender.com (pick "Start chat" to play a customer)
- Discovery note: [docs/discovery.md](docs/discovery.md) · Design: [ARCHITECTURE.md](ARCHITECTURE.md)
- Operations console: `/ops`, test password `ndrpilot-demo` (unless `OPS_PASSWORD` is set)

## Feature status

| Feature | Status |
|---|---|
| TMS client: pagination, rate limit, retries, idempotent writes | Built, run against the sandbox |
| Conversation agent in English, Hinglish, Hindi, Tamil | Built, run against the sandbox |
| Evaluation hooks (`/api/eval/...`) | Built, run locally |
| Rescue Lab (console tab) | Dry-run a real failed delivery three ways against a simulated TMS, including lost responses and outages. Rules only, so no model cost |
| "I didn't order this" | Asks once whether someone at home ordered it; returns the parcel only on a yes, per the client's rule |
| TMS does not confirm a change | Retried 3 more times, 5 minutes apart, then left to the team. The customer is told "Done" only once confirmed |
| Reminder, STOP, PII masking, timeline | Built, tested |
| "No need" | Asks whether to stop messaging before opting out. Abuse with a clear request to stop opts out at once |
| No reply for 24 hours | Chat closed as "no response"; the parcel is not marked for return |
| MongoDB storage and LangGraph checkpoints | Built, run against Atlas |
| Eval harness | 300/300 with rules only; the rules were tuned on these samples |
| Automatic outreach for new failed deliveries | Built, tested |
| Ops console: filters, conversation view, takeover, metrics | Built |
| Deployment (Render) | Live |
| Customer web chat with private links and demo launcher | Built, checked in a browser |
| Per-brand tone, allowed actions and languages | Built, tested |
| Cost per rescued shipment | Built; prices and exchange rate are stated assumptions |
| Voice call for silent customers | Built as an in-browser call (not a phone call); speech itself not tested automatically |
| English view in the console | Template replies shown in English; customer messages shown as what the agent understood (not a word-for-word translation). No model cost |

**Privacy limitation of voice:** the call uses the browser's speech recognition. In Chrome this sends the audio to Google's servers, so anything spoken (including an address) leaves this system unmasked. A real rollout would need a speech service under a data agreement, or voice switched off per brand (**Brand settings**).

The customer chat looks like a messaging app but is not connected to WhatsApp. In
production a messaging provider would send each customer their chat link.

## Setup (Node 22+)

```sh
cp server/.env.example server/.env   # fill in the keys listed there
npm run build                        # installs and builds client and server
npm start                            # http://localhost:3000/ops
npm test
```

For development run `npm run dev` in `server/` and in `client/` (`npx vite`).
In `server/`: `npm run check` tests MongoDB and Groq, `npm run eval` replays the
300 samples (needs `data/`).

## Deploy (Render)

Node web service, Root Directory empty, Build `npm run build`, Start `npm start`,
health check `/api/health`, plus the variables from `server/.env.example`.

On Windows, if every test file fails with `reading 'config'`, `cd` to the folder
using an uppercase drive letter (`K:` rather than `k:`).

The pilot pack is not committed. To use it, unzip `ndr_events.jsonl` and
`sample_conversations.jsonl` into `data/`.

## AI usage log

- 25 Dec: AI coding assistant: planning review, sandbox probing, TMS integration module and tests.
- 25 Dec: AI coding assistant: conversation agent, evaluation hooks and eval harness.
- 25 Dec: AI coding assistant: automatic outreach, operations console and deployment setup.
- 25 Dec: AI coding assistant: customer chat, chat links and landing page.
- 25 Dec: AI coding assistant: console redesign, navigation and discovery note.
- 25 Dec: AI coding assistant: cost per rescue, brand settings and in-browser voice call.
