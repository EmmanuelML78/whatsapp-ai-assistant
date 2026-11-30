import type { AppointmentRepository } from '../../appointments/application/ports/appointment-repository.port.js';
import type { ConversationRepository } from '../../conversations/application/ports/conversation-repository.port.js';
import type { Author, HandoffReason } from '../../conversations/domain/conversation.js';
import type { Runtime } from '../../shared/application/runtime.port.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Metrics {
  conversations: { total: number; activeLast24h: number; waitingForHuman: number };
  /** Reasons of the conversations a person owns right now. */
  handoffsByReason: Partial<Record<HandoffReason, number>>;
  messages: Record<Author, number>;
  /** Share of replies written by the bot, from 0 to 1; null before any reply. */
  automationRate: number | null;
  appointments: { total: number; upcoming: number };
}

/** What the clinic owner sees at a glance. Computed on read: fine for a single clinic's volume. */
export class GetMetrics {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly appointments: AppointmentRepository,
    private readonly runtime: Runtime,
  ) {}

  async execute(): Promise<Metrics> {
    const now = this.runtime.now().getTime();
    const [conversations, appointments] = await Promise.all([this.conversations.findAll(), this.appointments.findAll()]);

    const messages: Record<Author, number> = { customer: 0, bot: 0, agent: 0 };
    const handoffsByReason: Partial<Record<HandoffReason, number>> = {};
    let waitingForHuman = 0;
    for (const c of conversations) {
      for (const m of c.messages) messages[m.author]++;
      if (c.status === 'human') {
        waitingForHuman++;
        if (c.handoffReason) handoffsByReason[c.handoffReason] = (handoffsByReason[c.handoffReason] ?? 0) + 1;
      }
    }
    const replies = messages.bot + messages.agent;

    return {
      conversations: {
        total: conversations.length,
        activeLast24h: conversations.filter((c) => now - c.lastActivityAt.getTime() <= DAY_MS).length,
        waitingForHuman,
      },
      handoffsByReason,
      messages,
      automationRate: replies ? messages.bot / replies : null,
      appointments: { total: appointments.length, upcoming: appointments.filter((a) => a.start.getTime() >= now).length },
    };
  }
}
