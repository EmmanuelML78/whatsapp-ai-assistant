import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getConversation, NotFoundError } from '@/lib/api';
import { formatPhone, messageTime, reasonLabel } from '@/lib/format';
import type { Author } from '@/lib/types';
import { giveBackToAssistant } from '../../actions';
import { Composer } from './composer';
import { ScrollToNewest } from './scroll-to-newest';

const AUTHOR: Record<Author, string> = { customer: 'Paciente', bot: 'Asistente', agent: 'Equipo' };

export default function ConversationPage({ params }: PageProps<'/conversations/[id]'>) {
  return (
    <Suspense fallback={<p className="empty frame">Cargando conversación…</p>}>
      <Thread params={params} />
    </Suspense>
  );
}

async function Thread({ params }: { params: PageProps<'/conversations/[id]'>['params'] }) {
  const { id } = await params;
  const conversation = await getConversation(id).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const human = conversation.status === 'human';
  const now = new Date();

  return (
    <div className="thread-page">
      <header className="thread-head">
        <div>
          <Link className="back" href="/">
            Volver a las conversaciones
          </Link>
          <h1>{formatPhone(conversation.customerPhone)}</h1>
        </div>
        <span className="status" data-status={conversation.status}>
          {human ? reasonLabel(conversation.handoffReason) || 'La atiende el equipo' : 'La atiende el asistente'}
        </span>
        {human && (
          <form action={giveBackToAssistant.bind(null, conversation.id)}>
            <button type="submit" className="quiet">
              Devolver al asistente
            </button>
          </form>
        )}
      </header>

      <ol className="messages" aria-label="Mensajes">
        {conversation.messages.map((m, index) => (
          <li key={index} className="bubble" data-author={m.author}>
            <p>{m.text}</p>
            <span className="meta">
              {AUTHOR[m.author]}, <time dateTime={m.at}>{messageTime(m.at, now)}</time>
            </span>
          </li>
        ))}
      </ol>
      <ScrollToNewest />

      <Composer conversationId={conversation.id} takesOver={!human} />
    </div>
  );
}
