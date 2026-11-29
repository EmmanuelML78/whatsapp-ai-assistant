# WhatsApp AI Assistant for clinics

An AI assistant that answers patients on WhatsApp for a (fictional) dental clinic: it answers FAQs, books appointments and hands the conversation to a human when it is unsure or when the patient asks for one.

> Work in progress. Done: domain core, booking rules, human handoff, offline assistant, Claude assistant, HTTP simulator. Next: WhatsApp Cloud API adapter, Postgres, Next.js admin panel.

## Architecture

Hexagonal (ports and adapters), organized by feature:

```
apps/api/src/
├── conversations/
│   ├── domain/          Conversation aggregate (bot/human ownership invariant)
│   ├── application/     HandleInboundMessage use case + ports (assistant, messaging, repository)
│   └── infrastructure/  Claude and rule-based assistants, console messaging, in-memory repository, HTTP controllers
├── appointments/
│   ├── domain/          SchedulePolicy (business hours, slot alignment, no past slots)
│   ├── application/     BookAppointment use case + repository port (atomic save-if-free)
│   └── infrastructure/  In-memory repository
├── clinic/              Clinic profile: FAQ, hours, customer-facing message templates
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
curl localhost:3000/conversations
curl localhost:3000/appointments
```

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

## License

MIT
