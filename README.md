# WhatsApp AI Assistant for clinics

https://github.com/user-attachments/assets/527c94c6-8663-4887-8d86-c1059bd56bde

A WhatsApp assistant for a (fictional) dental clinic in Medellín. It answers frequent questions, books appointments without double booking, and hands the conversation to a person when it is unsure or the patient asks. Staff see who is waiting, reply from an admin panel, and give the conversation back to the assistant.

**Stack:** NestJS 12 (hexagonal), Claude API, WhatsApp Cloud API, PostgreSQL with Drizzle, Next.js 16, Vitest. MIT licensed.

## Quick path

Requires Node 24+ and pnpm.

```bash
pnpm install
pnpm test && pnpm test:e2e                      # unit, contract and HTTP tests; no Docker needed
pnpm --filter api build
ADMIN_TOKEN=dev-token pnpm --filter api start   # API on http://localhost:3000, offline assistant
ADMIN_TOKEN=dev-token pnpm demo                 # in a second terminal: a scripted walk-through
```

The demo shows FAQ answers, a booking, a second patient asking for the same slot, a handoff to a person, a staff reply and the metrics. `pnpm demo:video` records the same story as a 1080p video with Playwright and your installed Chrome, with an original synthesized music bed (needs Python with NumPy and SciPy, and ffmpeg; output in `scripts/demo-video/out/`).

To see it in the panel:

```bash
API_URL=http://localhost:3000 ADMIN_TOKEN=dev-token PANEL_PASSWORD=<choose one> pnpm dev:web   # http://localhost:3001
```

## How it is built

```
apps/
├── api/src/
│   ├── conversations/   Conversation aggregate, HandleInboundMessage, staff actions, Claude/rules assistants, WhatsApp adapters
│   ├── appointments/    SchedulePolicy, BookAppointment, in-memory and Postgres repositories
│   ├── metrics/         GetMetrics
│   ├── clinic/          Clinic profile: FAQ, hours, message templates
│   ├── database/        Drizzle connection, schema index, PGlite test database
│   └── shared/          Runtime and lock ports, admin token guard
└── web/src/             Next.js panel: sign-in, inbox, conversation thread
```

The assistant only **decides** (`reply`, `book_appointment`, `handoff`); the use case applies the decision. Diagrams, ports, decisions with their trade-offs, and known limits are in [docs/architecture.md](docs/architecture.md).

## Configuration

Everything runs offline with safe defaults; each variable switches one adapter.

| Variable | App | Default | Meaning |
| --- | --- | --- | --- |
| `ADMIN_TOKEN` | api, web | none | Bearer token for the admin API; with none set, admin routes answer 401. The panel signs its session with it. |
| `PANEL_PASSWORD` | web | none | Password staff type to open the panel |
| `API_URL` | web | `http://localhost:3000` | Where the API runs |
| `ASSISTANT_PROVIDER` | api | `rules` | `rules` (offline) or `claude` |
| `ANTHROPIC_API_KEY` | api | none | Claude API key (or an `ant auth login` profile) |
| `CLAUDE_MODEL` | api | `claude-opus-5-5` | Model id |
| `CLAUDE_EFFORT` | api | `low` | `low`, `medium`, `high`, `xhigh` or `max` |
| `PERSISTENCE` | api | `memory` | `memory` or `postgres` |
| `DATABASE_URL` | api | none | Required with `PERSISTENCE=postgres` |
| `MESSAGING_PROVIDER` | api | `console` | `console` logs replies, `whatsapp` sends them |
| `WHATSAPP_VERIFY_TOKEN` | api | none | String you also type in the Meta webhook settings |
| `WHATSAPP_APP_SECRET` | api | none | Meta app secret; unsigned deliveries get 403 |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | api | none | Required with `MESSAGING_PROVIDER=whatsapp` |
| `WHATSAPP_GRAPH_VERSION` | api | `v27.0` | Graph API version |

## Use Claude

```bash
ASSISTANT_PROVIDER=claude ANTHROPIC_API_KEY=sk-ant-... ADMIN_TOKEN=dev-token pnpm dev:api
```

Claude answers FAQs in text and calls one of two strict tools, `book_appointment` or `handoff_to_human`. A refusal or invalid tool input hands the conversation to a person. Requests cache the clinic system prompt and enable server-side refusal fallbacks.

## Keep data in PostgreSQL

```bash
docker compose up -d --wait
PERSISTENCE=postgres DATABASE_URL=postgres://clinic:clinic@localhost:5432/clinic ADMIN_TOKEN=dev-token pnpm dev:api
```

Migrations in `apps/api/drizzle/` run at startup. After a schema change, run `pnpm --filter api db:generate` and commit the generated SQL.

## Run on Kubernetes

A `Dockerfile` for the API and plain Kubernetes manifests (Deployment + Service for the API and for Postgres, with a ConfigMap and Secret) live in [k8s/](k8s/). On a local cluster (Docker Desktop, minikube or kind):

```bash
docker build -f apps/api/Dockerfile -t whatsapp-ai-assistant-api:local .
kubectl apply -f k8s/
kubectl port-forward svc/wa-api 3000:3000
```

[k8s/README.md](k8s/README.md) has the full walk-through, including why the API runs a single replica (it migrates at startup) and how to scale past one.

## Connect WhatsApp

Point the Meta webhook at `https://<your-host>/webhooks/whatsapp` (a tunnel for local tests) and subscribe to `messages`. The webhook answers Meta's verification challenge, checks the HMAC-SHA256 signature of the raw body before anything else, ignores statuses and media, and processes each message id once.

## API

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /simulator/messages {from, text}` | none (development) | Chat with the assistant without WhatsApp |
| `GET/POST /webhooks/whatsapp` | Meta verify token / signature | WhatsApp Cloud API webhook |
| `GET /conversations`, `GET /conversations/:id` | admin token | Read conversations |
| `POST /conversations/:id/agent-messages {text}` | admin token | Reply as staff (takes the conversation over) |
| `POST /conversations/:id/return-to-bot` | admin token | Give the conversation back to the assistant |
| `GET /appointments`, `GET /metrics` | admin token | Bookings and the panel summary |

## License

MIT
