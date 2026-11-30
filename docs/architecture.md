# Architecture

The assistant decides, the application applies. Every rule that matters (booking, handoff, who may reply) lives in plain TypeScript that tests run without an LLM, WhatsApp or a database. Claude, Meta and Postgres are adapters behind ports, chosen by configuration.

## What happens when a patient writes

```mermaid
sequenceDiagram
    participant P as Patient (WhatsApp)
    participant W as Webhook adapter
    participant H as HandleInboundMessage
    participant A as Assistant port (Claude or rules)
    participant B as BookAppointment
    participant R as Repositories
    participant M as Messaging port (Cloud API)

    P->>W: POST /webhooks/whatsapp (signed)
    W->>W: check X-Hub-Signature-256, skip seen message ids
    W->>H: execute({from, text})
    H->>H: lock this phone (one message at a time)
    H->>R: load or start the conversation
    alt a person owns the conversation
        H->>R: save the message, no bot reply
    else the bot owns it
        H->>A: decide(history, clinic, now)
        A-->>H: reply | book_appointment | handoff
        opt book_appointment
            H->>B: book(name, start)
            B->>R: insert if the slot is free (unique index)
        end
        H->>R: save conversation
        H->>M: send reply
    end
```

## Ports and adapters

| Port | What it hides | Adapters | Picked by |
| --- | --- | --- | --- |
| `AssistantPort` | Who writes the answer | `RuleBasedAssistant` (offline), `ClaudeAssistant` | `ASSISTANT_PROVIDER` |
| `MessagingPort` | How a reply reaches the patient | `ConsoleMessaging`, `WhatsAppCloudMessaging` | `MESSAGING_PROVIDER` |
| `ConversationRepository`, `AppointmentRepository`, `ProcessedMessages` | Where state lives | In-memory, Postgres (Drizzle) | `PERSISTENCE` |
| `KeyedLock` | Ordering of work per patient | `InProcessKeyedLock` | — |
| `Runtime` | Clock and ids | System runtime; fixed clock in tests | — |

Each feature folder (`conversations`, `appointments`, `metrics`, `clinic`) holds its own `domain/`, `application/` and `infrastructure/`; the folder names say what the product does.

## Decisions

| Decision | Why | Trade-off |
| --- | --- | --- |
| The assistant returns a decision object; the use case executes it | The LLM never touches state; booking rules and handoff are tested without Claude | Tools must map onto decisions the use case knows |
| One Claude call per message, `tool_choice: auto` with strict tools | A front-desk reply is not an agent loop; Opus 5.5 rejects forced tool choice | Claude may answer in text when a tool would fit; the prompt steers it |
| Refusal or invalid tool input becomes a handoff | A person answers when the model cannot; nothing is invented | More handoffs on odd inputs |
| Unique index on the appointment start + `ON CONFLICT DO NOTHING` | Atomic slot booking with no read that two requests could both pass | One chair per clinic; several chairs need a resource column in the key |
| Per-phone lock around inbound messages and staff actions | Two messages from one patient never overwrite each other | In-process only; several API instances need a shared lock behind the same port |
| Webhook: verify signature on the raw body, dedupe by message id, always 200 after a valid signature | Meta signs bytes, retries for days and redelivers | A message whose handling fails is logged, not retried |
| Repository contract tests run against in-memory and PGlite | Proves the adapters are interchangeable; `pnpm test` needs no Docker | PGlite is one connection; real concurrency was checked separately on Postgres 18 |
| Admin API behind a bearer token; the panel holds it server-side | The browser never sees the token; the panel signs its own 12-hour session | One shared staff password; sign-out does not revoke a copied cookie |

## How it is tested

| Layer | Tool | Examples |
| --- | --- | --- |
| Domain and use cases | Vitest, fakes for ports | Booking rules, handoff, bot silence after takeover, concurrent messages |
| Adapters | Contract tests | Same specs for in-memory and Postgres repositories |
| HTTP | Vitest + Supertest | Simulator, webhook signature and dedupe, admin routes and token forms, persistence across restarts |
| Panel | Vitest | Session token, formatting, inbox order |
| End to end | `pnpm demo`, browser | The scripted demo, sign-in and takeover in the panel |

## Known limits

- One API instance: the per-patient lock and the in-memory dedupe are per process.
- The simulator endpoint has no authentication; disable it outside development.
- The panel has one staff password and no sign-in rate limit.
- Claude replies were not exercised against the live API in this repository's checks (no key on the build machine); the adapter is covered with a fake client.
