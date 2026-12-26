# Discovery note: Dellivery NDR rescue pilot

## The problem
Dellivery ships for about 2,000 D2C brands. About 18% of cash-on-delivery shipments fail on the first attempt (an NDR). Each one that ends in a return to origin (RTO) costs the brand ₹150 to ₹200 in freight, and brands are leaving over RTO rates.

## Users
- **Customers** need to fix the delivery quickly, in their own language, without a phone call.
- **NDR desk** (40 people, Gurugram) needs to see every case, step in, and stop dialling from a spreadsheet.
- **Head of last-mile operations** needs proof of rescues and their cost.
- **Brands** want fewer returns and no promises made in their name. **Couriers** need one clear instruction.

## Today's process
The courier marks a failed delivery; the desk calls from a spreadsheet and reaches about 35% of customers, often after the shipment is already marked for return, with no reliable record of what was agreed. The main failure is **speed and reach**, so the pilot contacts automatically and leaves the exceptions to people.

## Success metrics (4 weeks, pilot brands)
| Metric | Today | Target | How we measure it |
|---|---|---|---|
| RTO rate | 31% | below 24% | Returned shipments ÷ shipments with an NDR |
| Re-attempt success | not known | above 70% | Delivered on the re-attempt ÷ re-attempts booked |
| Time to first contact | not known | within 30 min | NDR time to first message |
| Customers reached | about 35% | to be set after week 1 | Customers who reply ÷ customers messaged |
| Median time to resolve | not known | under 2 hours | First message to confirmed action |
| Cost per rescued shipment | about ₹4 (test chats) | ₹10 or less | (LLM + hosting + messaging) ÷ rescued shipments |

**Cost per order (estimate).** Now about ₹0.53 (hosting only). On WhatsApp at 1,000 orders a month, ₹0.90 to ₹1.60 (hosting, LLM, messages), so at least 16% must be rescued to stay within ₹10 per rescue. A 2-minute phone call could take one order to about ₹12.

**An honest limit.** The sandbox reports no delivery confirmation, so the console's "rescued" figure counts a re-attempt, address change or prepaid switch that is *verified in the TMS*. That is a leading indicator, not a delivered parcel. Before claiming an RTO reduction we need final delivery status from the live TMS.

**Attribution.** For the first four weeks, keep a random share of NDRs on the current desk process. Without that comparison, season and courier changes could be mistaken for our effect.

## Week 1 of a real rollout
Start with two or three brands and watch daily:
- **Wrong writes.** Audit a sample of conversations against what was written. Any wrong reschedule or address is the first thing to fix.
- **Reply rate**, by language and failure reason, to see whether the opening message works.
- **Messages the agent did not understand**, and hand-offs to the desk.
- **Failed or unconfirmed TMS writes.**
- **Opt-outs and abusive replies**, as a signal that we are annoying people.
- **Time from NDR to first message**, against the 30-minute target.

## Scope
Automatic contact for new NDRs (capped in the demo); five failure reasons in English, Hinglish, Hindi and Tamil; outcomes of new slot, corrected address with pincode check, prepaid switch, return and opt-out; confirmation before every change (STOP acts at once); one reminder then hand-over (closed after 24 silent hours, never auto-returned), with one optional in-browser voice call; per-brand tone, actions and languages; a console with conversations, takeover, timeline and metrics.

**Not in scope:** real WhatsApp delivery (needs a verified business account and approved templates); discounts, refunds or free delivery (brands forbid them); collecting payment (the TMS sends the link); delivery confirmation (not in the sandbox); real telephone calls (need a telephony provider and consent); individual operator accounts (needed next; the console uses one demo login).

## Decisions and trade-offs
- **Code decides, the model only interprets.** Business rules choose every change and all replies are fixed text. The agent is less chatty but cannot promise anything.
- **Rules first, LLM second.** Common replies cost nothing and no data leaves the server. Unusual phrasing depends on the model.
- **Polling over webhooks**, because the TMS webhook drops events.
- **"I never ordered this."** After one confirmation we return the parcel and do not argue, as operations asked. Some of these may be a family member's order.

## Risks
| Risk | What we do | Still open |
|---|---|---|
| Double-booked re-attempt (courier penalty) | Check before writing, fixed idempotency key, check again after a lost response | None known |
| Message misread | Customer confirms before any write; desk can take over | Unseen phrasing is untested |
| LLM quota or outage | Ask again, then hand to the desk | Free tier: 100 requests a day per model |
| Personal data in AI logs | Addresses parsed by code; phone, pincode and names masked | Pattern-based masking can miss unusual formats |
| Customer never gets the chat | Demo launcher and operator-created links | Needs a messaging provider |
| TMS slow or down; server sleeps | Retries, 30-per-minute limiter, state in the database | Needs a retry queue and an always-on host |

## Questions for Dellivery
1. Can the live TMS report whether a re-attempt was delivered?
2. Who sends the chat link to the customer, and on which channel?
3. Should some brands restrict prepaid switching or returns?
