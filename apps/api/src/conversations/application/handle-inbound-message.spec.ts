import { HandleInboundMessage } from './handle-inbound-message.js';
import type { AssistantDecision, AssistantPort } from './ports/assistant.port.js';
import type { OutboundMessage, MessagingPort } from './ports/messaging.port.js';
import { InMemoryConversationRepository } from '../infrastructure/in-memory-conversation.repository.js';
import { BookAppointment } from '../../appointments/application/book-appointment.js';
import { InMemoryAppointmentRepository } from '../../appointments/infrastructure/in-memory-appointment.repository.js';
import { SchedulePolicy } from '../../appointments/domain/schedule-policy.js';
import { sampleClinic } from '../../clinic/sample-clinic.js';
import { InProcessKeyedLock } from '../../shared/infrastructure/in-process-keyed-lock.js';

const now = new Date('2026-11-30T13:00:00Z');
const local = (isoLocal: string) => new Date(`${isoLocal}:00-05:00`);

class ScriptedAssistant implements AssistantPort {
  calls = 0;
  constructor(private readonly decision: AssistantDecision | Error) {}
  async decide(): Promise<AssistantDecision> {
    this.calls++;
    if (this.decision instanceof Error) throw this.decision;
    return this.decision;
  }
}

class RecordingMessaging implements MessagingPort {
  sent: OutboundMessage[] = [];
  async send(message: OutboundMessage): Promise<void> {
    this.sent.push(message);
  }
}

function setup(decision: AssistantDecision | Error) {
  const conversations = new InMemoryConversationRepository();
  const appointments = new InMemoryAppointmentRepository();
  const assistant = new ScriptedAssistant(decision);
  const messaging = new RecordingMessaging();
  let seq = 0;
  const deps = { now: () => now, nextId: () => `id-${++seq}` };
  const book = new BookAppointment(appointments, new SchedulePolicy(sampleClinic.schedule), deps);
  const handle = new HandleInboundMessage(conversations, assistant, messaging, book, sampleClinic, deps, new InProcessKeyedLock());
  return { handle, conversations, appointments, assistant, messaging };
}

describe('HandleInboundMessage', () => {
  it('handles concurrent messages from the same customer one after the other, losing none', async () => {
    const { handle, conversations } = setup({ kind: 'reply', text: 'ok' });

    const results = await Promise.all([
      handle.execute({ from: '573001112233', text: 'Hola' }),
      handle.execute({ from: '573001112233', text: 'Quiero una cita' }),
      handle.execute({ from: '573001112233', text: '¿Cuánto cuesta?' }),
    ]);

    expect(new Set(results.map((r) => r.conversationId)).size).toBe(1);
    const stored = await conversations.findByPhone('573001112233');
    expect(stored?.messages.filter((m) => m.author === 'customer').map((m) => m.text)).toEqual([
      'Hola',
      'Quiero una cita',
      '¿Cuánto cuesta?',
    ]);
    expect(stored?.messages).toHaveLength(6);
  });

  it('does not make different customers wait for each other', async () => {
    const { handle } = setup({ kind: 'reply', text: 'ok' });
    const results = await Promise.all([
      handle.execute({ from: '573000000001', text: 'Hola' }),
      handle.execute({ from: '573000000002', text: 'Hola' }),
    ]);
    expect(new Set(results.map((r) => r.conversationId)).size).toBe(2);
  });

  it('answers with the assistant reply, sends it and stores both messages', async () => {
    const { handle, conversations, messaging } = setup({ kind: 'reply', text: 'Abrimos a las 8:00.' });

    const result = await handle.execute({ from: '573001112233', text: '¿A qué hora abren?' });

    expect(result).toEqual({ conversationId: 'id-1', status: 'bot', reply: 'Abrimos a las 8:00.' });
    expect(messaging.sent).toEqual([{ to: '573001112233', text: 'Abrimos a las 8:00.' }]);
    const stored = await conversations.findByPhone('573001112233');
    expect(stored?.messages.map((m) => [m.author, m.text])).toEqual([
      ['customer', '¿A qué hora abren?'],
      ['bot', 'Abrimos a las 8:00.'],
    ]);
  });

  it('reuses the existing conversation for the same phone', async () => {
    const { handle, conversations } = setup({ kind: 'reply', text: 'ok' });

    await handle.execute({ from: '573001112233', text: 'Hola' });
    await handle.execute({ from: '573001112233', text: 'Otra pregunta' });

    expect(await conversations.findAll()).toHaveLength(1);
    expect((await conversations.findByPhone('573001112233'))?.messages).toHaveLength(4);
  });

  it('books the appointment the assistant asks for and confirms it', async () => {
    const { handle, appointments, messaging } = setup({
      kind: 'book_appointment',
      customerName: 'Ana',
      start: local('2026-12-01T09:00'),
    });

    const result = await handle.execute({ from: '573001112233', text: 'Quiero cita el martes a las 9' });

    expect(await appointments.findAll()).toHaveLength(1);
    expect(result.reply).toBe(sampleClinic.messages.appointmentConfirmed('Ana', local('2026-12-01T09:00')));
    expect(messaging.sent).toHaveLength(1);
  });

  it('offers alternatives when the requested slot cannot be booked', async () => {
    const { handle, appointments } = setup({
      kind: 'book_appointment',
      customerName: 'Ana',
      start: local('2026-12-01T09:15'),
    });

    const result = await handle.execute({ from: '573001112233', text: 'cita martes 9:15' });

    expect(await appointments.findAll()).toHaveLength(0);
    expect(result.reply).toBe(
      sampleClinic.messages.appointmentUnavailable([
        local('2026-12-01T09:30'),
        local('2026-12-01T10:00'),
        local('2026-12-01T10:30'),
      ]),
    );
  });

  it('hands off to a human when the assistant decides so', async () => {
    const { handle, conversations } = setup({ kind: 'handoff', reason: 'assistant_unsure' });

    const result = await handle.execute({ from: '573001112233', text: '¿Me pueden facturar a mi empresa?' });

    expect(result).toEqual({ conversationId: 'id-1', status: 'human', reply: sampleClinic.messages.handoff });
    const stored = await conversations.findByPhone('573001112233');
    expect(stored?.handoffReason).toBe('assistant_unsure');
    expect(stored?.messages.at(-1)).toMatchObject({ author: 'bot', text: sampleClinic.messages.handoff });
  });

  it('stops answering once the conversation belongs to a human', async () => {
    const { handle, assistant, messaging } = setup({ kind: 'handoff', reason: 'customer_requested_human' });
    await handle.execute({ from: '573001112233', text: 'Quiero hablar con una persona' });

    const result = await handle.execute({ from: '573001112233', text: '¿Hola?' });

    expect(result).toEqual({ conversationId: 'id-1', status: 'human', reply: undefined });
    expect(assistant.calls).toBe(1);
    expect(messaging.sent).toHaveLength(1);
  });

  it('falls back to a human when the assistant fails', async () => {
    const { handle, conversations } = setup(new Error('LLM timeout'));

    const result = await handle.execute({ from: '573001112233', text: 'Hola' });

    expect(result.status).toBe('human');
    expect(result.reply).toBe(sampleClinic.messages.handoff);
    expect((await conversations.findByPhone('573001112233'))?.handoffReason).toBe('assistant_error');
  });
});
