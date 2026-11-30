# WhatsApp AI Assistant for clinics

An AI assistant that answers patients on WhatsApp for a (fictional) dental clinic: it answers FAQs, books appointments and hands the conversation to a human when it is unsure or when the patient asks for one.

> Work in progress. Done: domain core, booking rules, human handoff, offline assistant, Claude assistant, WhatsApp Cloud API webhook and sender, Postgres persistence, HTTP simulator, Next.js admin panel. Next: deployment notes and a demo script.

## Architecture

Two apps in a pnpm workspace: `apps/api` (NestJS, hexagonal) and `apps/web` (Next.js admin panel).

```
apps/api/src/
├── conversations/
│   ├── domain/          Conversation aggregate (bot/human ownership invariant)
│   ├── application/     HandleInboundMessage use case + ports (assistant, messaging, repository)
│   └── infrastructure/  Claude and rule-based assistants, WhatsApp webhook + sender, console messaging, in-memory repository, HTTP controllers
├── appointments/
│   ├── domain/          SchedulePolicy (business hours, slot alignment, no past slots)
│   ├── application/     BookAppointment use case + repository port (atomic save-if-free)
│   └── infrastructure/  In-memory and Postgres repositories (unique slot index)
├── metrics/             GetMetrics: conversations, replies, appointments at a glance
├── clinic/              Clinic profile: FAQ, hours, customer-facing message templates
├── database/            Drizzle connection, schema index, PGlite test database
└── shared/              Runtime port (clock, id generator)
```

The assistant only **decides** (`reply`, `book_appointment`, `handoff`); the use case applies the decision. That keeps the LLM away from state and makes every rule testable without it.

## Run locally

Requires Node 24+ and pnpm.

```bash
pnpm install
pnpm test          # unit tests
pnpm test:e2e      # HTTP tests
pnpm dev:api       # http://localhost:3000
```

Chat with the assistant without WhatsApp:

```bash
curl -X POST localhost:3000/simulator/messages \
  -H 'content-type: application/json' \
  -d '{"from":"573001112233","text":"cita 2026-12-01 09:30, mi nombre es Ana Gómez"}'
curl -H "authorization: Bearer $ADMIN_TOKEN" localhost:3000/conversations
curl -H "authorization: Bearer $ADMIN_TOKEN" localhost:3000/appointments
```

## Admin panel

The clinic staff sees who is waiting for a person, answers from the panel (the patient gets it on WhatsApp and the bot stops replying in that conversation), and gives the conversation back to the assistant when done.

```bash
# Terminal 1: the API, with a long random admin token
ADMIN_TOKEN=<token> pnpm dev:api
# Terminal 2: the panel on http://localhost:3001
API_URL=http://localhost:3000 ADMIN_TOKEN=<same token> PANEL_PASSWORD=<staff password> pnpm dev:web
```

| Variable | App | Meaning |
| --- | --- | --- |
| `ADMIN_TOKEN` | api, web | Bearer token for `/conversations`, `/appointments`, `/metrics`. With none set, those routes answer 401. The panel also signs its session cookie with it. |
| `PANEL_PASSWORD` | web | Password staff type on the sign-in page |
| `API_URL` | web | Where the API runs (default `http://localhost:3000`) |

- The admin token stays on the panel's server: pages and server actions call the API, the browser never sees it.
- Sign-in sets an HttpOnly, SameSite=Lax cookie signed with HMAC-SHA256 that lasts 12 hours; every data read and action checks it first.
- Admin API: `GET /conversations`, `GET /conversations/:id`, `POST /conversations/:id/agent-messages {text}`, `POST /conversations/:id/return-to-bot`, `GET /metrics`, `GET /appointments`.

## Persist data in PostgreSQL

By default everything lives in memory. To keep data across restarts:

```bash
docker compose up -d --wait
PERSISTENCE=postgres DATABASE_URL=postgres://clinic:clinic@localhost:5432/clinic pnpm dev:api
```

The API applies the SQL migrations in `apps/api/drizzle/` at startup. After a schema change, run `pnpm --filter api db:generate` and commit the generated migration.

- Double booking is prevented by a unique index on the appointment start: the insert either takes the slot or does nothing, with no lookup two requests could both pass.
- Processed WhatsApp message ids are stored too, so redeliveries are ignored after a restart.
- Repository tests run the same contract against the in-memory adapters and a real PostgreSQL (PGlite, in-process), so no Docker is needed for `pnpm test`.

## Use Claude as the assistant

By default the app runs offline with a rule-based assistant. To use Claude:

| Variable | Default | Meaning |
| --- | --- | --- |
| `ASSISTANT_PROVIDER` | `rules` | `rules` (offline) or `claude` |
| `ANTHROPIC_API_KEY` | none | Claude API key (or an `ant auth login` profile) |
| `CLAUDE_MODEL` | `claude-opus-5-5` | Model id |
| `CLAUDE_EFFORT` | `low` | `low`, `medium`, `high`, `xhigh` or `max` |

```bash
ASSISTANT_PROVIDER=claude ANTHROPIC_API_KEY=sk-ant-... pnpm dev:api
```

Claude answers in text for FAQs and calls one of two strict tools, `book_appointment` or `handoff_to_human`; the use case validates and applies that decision. A refusal or an invalid tool input hands the conversation to a person. Requests enable server-side refusal fallbacks (`fallbacks: "default"`) and cache the clinic system prompt.

## Connect WhatsApp (Cloud API)

| Variable | Default | Meaning |
| --- | --- | --- |
| `MESSAGING_PROVIDER` | `console` | `console` logs replies, `whatsapp` sends them |
| `WHATSAPP_VERIFY_TOKEN` | none | Any string you also type in the Meta app webhook settings |
| `WHATSAPP_APP_SECRET` | none | Meta app secret; webhook deliveries without a matching `X-Hub-Signature-256` get 403 |
| `WHATSAPP_ACCESS_TOKEN` | none | Cloud API access token (required with `MESSAGING_PROVIDER=whatsapp`) |
| `WHATSAPP_PHONE_NUMBER_ID` | none | Business phone number id (required with `MESSAGING_PROVIDER=whatsapp`) |
| `WHATSAPP_GRAPH_VERSION` | `v27.0` | Graph API version |

Point the Meta webhook at `https://<your-host>/webhooks/whatsapp` (for local tests, expose port 3000 with a tunnel) and subscribe to the `messages` field.

- `GET /webhooks/whatsapp` answers Meta's verification challenge when `hub.verify_token` matches.
- `POST /webhooks/whatsapp` checks the HMAC-SHA256 signature of the raw body before anything else, ignores statuses and non-text messages, and processes each message id once (Meta redelivers). It always answers 200 after a valid signature, so a failing message is logged instead of retried for days.

## License

MIT
