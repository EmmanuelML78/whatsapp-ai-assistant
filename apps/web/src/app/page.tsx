import Link from 'next/link';
import { Suspense } from 'react';
import { getConversations, getMetrics } from '@/lib/api';
import { formatPhone, formatRate, reasonLabel, sortForInbox, timeAgo } from '@/lib/format';
import type { Conversation } from '@/lib/types';
import { Masthead } from './masthead';

export default function InboxPage() {
  return (
    <div className="frame">
      <Masthead />
      <Suspense fallback={<p className="empty">Cargando conversaciones…</p>}>
        <Inbox />
      </Suspense>
    </div>
  );
}

async function Inbox() {
  const [conversations, metrics] = await Promise.all([getConversations(), getMetrics()]);
  const sorted = sortForInbox(conversations);
  const waiting = sorted.filter((c) => c.status === 'human');
  const handled = sorted.filter((c) => c.status === 'bot');
  const now = new Date();

  return (
    <main className="inbox">
      <section aria-labelledby="queue">
        <h1 id="queue" className="queue-headline" data-waiting={waiting.length > 0}>
          {waiting.length === 0
            ? 'Nadie espera respuesta'
            : waiting.length === 1
              ? '1 persona espera respuesta'
              : `${waiting.length} personas esperan respuesta`}
        </h1>
        <p className="queue-note">
          {waiting.length === 0
            ? 'El asistente está atendiendo todas las conversaciones. Puedes entrar a cualquiera y responder tú.'
            : 'El asistente dejó de responderles. Entra a la conversación, responde y, cuando termines, devuélvesela al asistente.'}
        </p>

        <div className="group">
          <h2>Esperan a una persona</h2>
          <Rows conversations={waiting} now={now} empty="No hay conversaciones esperando." />
        </div>

        <div className="group">
          <h2>Atendidas por el asistente</h2>
          <Rows
            conversations={handled}
            now={now}
            empty="Cuando un paciente escriba por WhatsApp, su conversación aparecerá aquí."
          />
        </div>
      </section>

      <aside aria-labelledby="figures-title" className="figures">
        <h2 id="figures-title">Resumen</h2>
        <dl className="figure-list">
          <div>
            <dt>Conversaciones activas hoy</dt>
            <dd>{metrics.conversations.activeLast24h}</dd>
          </div>
          <div>
            <dt>Conversaciones en total</dt>
            <dd>{metrics.conversations.total}</dd>
          </div>
          <div>
            <dt>Respuestas del asistente</dt>
            <dd>{formatRate(metrics.automationRate)}</dd>
          </div>
          <div>
            <dt>Citas próximas</dt>
            <dd>{metrics.appointments.upcoming}</dd>
          </div>
          <div>
            <dt>Citas agendadas</dt>
            <dd>{metrics.appointments.total}</dd>
          </div>
        </dl>
      </aside>
    </main>
  );
}

function Rows({ conversations, now, empty }: { conversations: Conversation[]; now: Date; empty: string }) {
  if (conversations.length === 0) return <p className="empty">{empty}</p>;

  return (
    <ul className="rows">
      {conversations.map((c) => {
        // What the patient said last is what staff need to triage, not the bot's answer.
        const last = c.messages.findLast((m) => m.author === 'customer');
        return (
          <li key={c.id}>
            <Link className="row" href={`/conversations/${c.id}`} data-status={c.status}>
              <span className="dot" aria-hidden="true" />
              <span className="who">{formatPhone(c.customerPhone)}</span>
              <time className="when" dateTime={c.lastActivityAt}>
                {timeAgo(c.lastActivityAt, now)}
              </time>
              {c.status === 'human' && <span className="why">{reasonLabel(c.handoffReason)}</span>}
              {last && <span className="preview">{last.text}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
