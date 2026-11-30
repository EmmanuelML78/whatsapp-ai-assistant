# WhatsApp AI Assistant (portfolio project)
Objective: AI WhatsApp assistant for a medical/dental clinic (FAQ, appointment booking, human handoff) with an admin panel. Branch: `feat/assistant-core`. Delivery: ask-on-risk. Test runner: Vitest (`pnpm test`, `pnpm test:e2e`).

## Specs
- S1 (L1, L3) "asistente de WhatsApp con IA para un negocio de ejemplo, como un consultorio o un restaurante" — example business: a clinic (assumption chosen by the agent).
- S2 (L1) Stack: "Next.js para el panel de administración, Nest para el backend, la API de Claude para el asistente, WhatsApp Cloud API y una base de datos Postgres".
- S3 (L1) "responde preguntas frecuentes, agenda citas y pasa la conversación a un humano cuando no sabe responder".
- S4 (L1) "El dueño ve las conversaciones y las métricas en el panel".
- S5 (L1) "con arquitectura hexagonal y tests desde el principio".
- S6 (assumption) Runs locally without external keys using fake adapters; real Claude/WhatsApp adapters are selected by configuration.
- S7 (assumption) Once a conversation is handed off to a human, the bot stops replying in it.
- S8 (assumption) Appointments: 30-minute slots inside business hours, no double booking, no past slots.

## Tasks
- T1 S2,S5 — Scaffold pnpm monorepo + NestJS 12 api app (Observe telemetry removed). Route: inline. Status: done (commit: see L4).
- T2 S3,S5,S7,S8 — Domain + application core (conversation, appointment book, HandleInboundMessage) with unit tests. Route: inline. Status: done — RED observed (modules missing), GREEN 22 tests.
- T3 S6 — Fake assistant + console messaging + in-memory repos; simulator HTTP endpoint with e2e test. Route: inline. Status: done — RED observed, GREEN 28 unit + 3 e2e; manual curl: greeting, handoff, silence after handoff, 400, 404.
- T4 S2,S3,S6 — Claude assistant adapter (tool use: book_appointment, handoff_to_human) + ASSISTANT_PROVIDER selection. Route: inline. Status: done — RED observed (module missing), GREEN 39 unit + 3 e2e; manual: default mode replies offline. Live Claude call not verified (no credentials on this machine).
- T5 S2,S6 — WhatsApp Cloud adapter: webhook verify, X-Hub-Signature-256 check, send API, MESSAGING_PROVIDER selection. Route: inline. Risk: item 2 (signature guard). Status: done — RED observed (modules missing), GREEN 52 unit + 8 e2e; manual curl: verify 200/403, signed POST 200 + conversation created, unsigned 403. Live Meta delivery not verified (no Meta app). Independent verifier: no blockers; 2 hardening fixes applied (see L7).
- T6 S2,S6,S8 — Postgres persistence (Drizzle repositories, processed message ids, migrations) + docker-compose, PERSISTENCE selection. Route: inline. Risk: item 4 (concurrent slot booking). Status: done — RED observed (modules missing), GREEN 74 unit + 11 e2e; manual on real Postgres 18 (Docker): 5 concurrent bookings of one slot -> 1 confirmed, 4 unavailable; data survives restart. Verifier: see L8.
- T7 S4 — Next.js admin panel: conversations, handoff takeover, metrics. Route: inline. Status: pending.
- T8 — README, architecture doc, demo script. Route: inline. Status: pending.

## Log
- L1 (2026-11-29, user accepted proposal "Sí, armémoslo") Proposal: "Proyecto de portafolio: asistente de WhatsApp con IA para un negocio de ejemplo, como un consultorio o un restaurante. Stack: Next.js para el panel de administración, Nest para el backend, la API de Claude para el asistente, WhatsApp Cloud API y una base de datos Postgres. Qué hace: responde preguntas frecuentes, agenda citas y pasa la conversación a un humano cuando no sabe responder. El dueño ve las conversaciones y las métricas en el panel." Plus: "construirlo con arquitectura hexagonal y tests desde el principio".
- L2 Location: `E:\Github\drop\whatsapp-ai-assistant` (access to `E:\Github` was denied; user can move it).
- L3 Agent defaults: clinic vertical, pnpm workspace, Jest, fake adapters first.
- L4 (2026-11-29) T1–T3 done. Scaffold test runner is Vitest (Nest 12 default), not Jest. Decision: assistant returns a decision object, use case applies it; handoff notice is stored as a bot message before ownership moves to a human. Next: T4 Claude adapter (load claude-api skill first).
- L5 (2026-11-29) T4 done. Decisions: one Messages call per inbound message (no agent loop) since the use case applies the decision; claude-opus-5-5, effort low (chat), strict tools with tool_choice auto (forced tool_choice is a 400 on Opus 5.5), server-side fallbacks "default", cached system prompt, current time as a trailing system message. Refusal/invalid tool input -> handoff assistant_unsure; max_tokens -> error -> assistant_error. Finding: sample FAQ said hours had a 12-2 pm break while the schedule books 08:00-18:00; fixed by aligning the FAQ text to the schedule (continuous hours). Next: T5 WhatsApp Cloud adapter.
- L6 (2026-11-29) T5 done. Decisions: hand-written signature guard (timingSafeEqual over raw body) because @nestjs/webhooks has no Meta scheme and no GET challenge; Graph API v27.0 (latest per Meta changelog, 2026-11-04); in-memory dedupe of the last 10k message ids, marked before processing (at-most-once; Postgres later); 200 after a valid signature even if handling fails. Next: T6 Postgres.
- L7 (2026-11-29) Independent security verification of T5: no request reaches the use case without a valid HMAC; fail-closed secret, GET verify and dedupe pass. Fixed: strict 64-hex check (Buffer.from hex accepted trailing junk), single-string hub.challenge, text/plain only on success. Regression tests added; GREEN 54 unit + 10 e2e. Known limits: dedupe per process, lost on restart.
- L8 (2026-11-30) T6 done. Decisions: Drizzle v1 rc + node-postgres; own DatabaseConnection provider instead of @nestjs/drizzle so PERSISTENCE=memory needs no database; tables live in each feature's infrastructure, src/database/schema.ts indexes them for drizzle-kit; messages stored as jsonb on the conversation row; slot atomicity via unique start + ON CONFLICT DO NOTHING; webhook dedupe via processed_messages insert. Tests: shared repository contracts over in-memory and PGlite. Known limit: two concurrent messages from the same customer can overwrite each other's appended message (last save wins); needs optimistic versioning or per-phone serialization. Next: T7 Next.js panel.
