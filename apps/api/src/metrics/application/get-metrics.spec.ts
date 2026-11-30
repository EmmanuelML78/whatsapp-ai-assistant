import { describe, expect, it } from 'vitest';
import { GetMetrics } from './get-metrics.js';
import { InMemoryAppointmentRepository } from '../../appointments/infrastructure/in-memory-appointment.repository.js';
import { Conversation } from '../../conversations/domain/conversation.js';
import { InMemoryConversationRepository } from '../../conversations/infrastructure/in-memory-conversation.repository.js';

const now = new Date('2026-11-30T15:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

describe('GetMetrics', () => {
  it('summarises conversations, replies and appointments', async () => {
    const conversations = new InMemoryConversationRepository();
    const appointments = new InMemoryAppointmentRepository();

    const answered = Conversation.start('c1', '573000000001', hoursAgo(2));
    answered.receive('Hola', hoursAgo(2));
    answered.replyAsBot('Hola, ¿en qué te ayudo?', hoursAgo(2));
    answered.receive('¿Precio?', hoursAgo(1));
    answered.replyAsBot('80.000 COP', hoursAgo(1));

    const waiting = Conversation.start('c2', '573000000002', hoursAgo(30));
    waiting.receive('Quiero una persona', hoursAgo(30));
    waiting.replyAsBot('Te comunico con el equipo.', hoursAgo(30));
    waiting.handOff('customer_requested_human', hoursAgo(30));

    const taken = Conversation.start('c3', '573000000003', hoursAgo(3));
    taken.receive('Hola', hoursAgo(3));
    taken.handOff('agent_took_over', hoursAgo(3));
    taken.replyAsAgent('Hola, soy Laura.', hoursAgo(3));

    for (const c of [answered, waiting, taken]) await conversations.save(c);
    const booked = { customerPhone: '573000000001', customerName: 'Ana', createdAt: hoursAgo(1) };
    await appointments.saveIfSlotFree({ ...booked, id: 'a1', start: hoursAgo(-24) });
    await appointments.saveIfSlotFree({ ...booked, id: 'a2', start: hoursAgo(48) });

    const metrics = await new GetMetrics(conversations, appointments, { now: () => now, nextId: () => 'x' }).execute();

    expect(metrics).toEqual({
      conversations: { total: 3, activeLast24h: 2, waitingForHuman: 2 },
      handoffsByReason: { customer_requested_human: 1, agent_took_over: 1 },
      messages: { customer: 4, bot: 3, agent: 1 },
      automationRate: 0.75,
      appointments: { total: 2, upcoming: 1 },
    });
  });

  it('reports a null automation rate before any reply', async () => {
    const metrics = await new GetMetrics(new InMemoryConversationRepository(), new InMemoryAppointmentRepository(), {
      now: () => now,
      nextId: () => 'x',
    }).execute();
    expect(metrics.automationRate).toBeNull();
    expect(metrics.conversations.total).toBe(0);
  });
});
