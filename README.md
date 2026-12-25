# NDR Pilot

AI-assisted recovery of failed deliveries (Dellivery NDR rescue).

## Feature status

| Feature | Status |
|---|---|
| TMS client: pagination, rate limit, retries, idempotent writes | Built, run against the sandbox |
| Conversation agent in English, Hinglish, Hindi, Tamil | Built, run against the sandbox |
| Evaluation hooks (`/api/eval/...`) | Built, run locally |
| Reminder, STOP, PII masking, timeline | Built, tested |
| MongoDB storage and LangGraph checkpoints | Built, run against Atlas |
| Eval harness | 300/300 with rules only; the rules were tuned on these samples |
| Customer chat, ops console, takeover, metrics, voice, deployment | Not built yet |

## Setup (Node 22+)

```sh
cd server
npm install
cp .env.example .env   # fill in the keys listed there
npm test
npm run smoke          # read-only check against the sandbox
npm run check          # MongoDB and Groq connections
npm run eval           # replay the 300 samples (needs data/)
npm run dev            # http://localhost:3000/api/health
```

On Windows, if every test file fails with `reading 'config'`, `cd` to the folder
using an uppercase drive letter (`K:` rather than `k:`).

The pilot pack is not committed. To use it, unzip `ndr_events.jsonl` and
`sample_conversations.jsonl` into `data/`.

## AI usage log

- 25 Dec: Claude Code: planning review, sandbox probing, TMS integration module and tests.
- 25 Dec: Claude Code: conversation agent, evaluation hooks and eval harness.
