import { describe, expect, it } from 'vitest';
import { ReplyAsAgent, ReturnToBot } from './agent-actions.js';
import type { MessagingPort, OutboundMessage } from './ports/messaging.port.js';
import { Conversation } from '../domain/conversation.js';
import { InMemoryConversationRepository } from '../infrastructure/in-memory-conversation.repository.js';
import { InProcessKeyedLock } from '../../shared/infrastructure/in-process-keyed-lock.js';

const now = new Date('2026-11-30T15:00:00Z');

async function setup() {
  const conversations = new InMemoryConversationRepository();
  const conversation = Conversation.start('conv-1', '573001112233', new Date('2026-11-30T14:00:00Z'));
  conversation.receive('Hola', new Date('2026-11-30T14:00:00Z'));
  await conversations.save(conversation);
  const sent: OutboundMessage[] = [];
  const messaging: MessagingPort = { send: async (m) => void sent.push(m) };
  const runtime = { now: () => now, nextId: () => 'unused' };
  const lock = new InProcessKeyedLock();
  return {
    conversations,
    sent,
    lock,
    reply: new ReplyAsAgent(conversations, messaging, runtime, lock),
    returnToBot: new ReturnToBot(conversations, runtime, lock),
  };
}

describe('ReplyAsAgent', () => {
  it('takes the conversation over, sends the reply and stores it as an agent message', async () => {
    const { reply, conversations, sent } = await setup();

    const result = await reply.execute({ conversationId: 'conv-1', text: 'Hola, soy Laura de recepción.' });

    expect(result?.status).toBe('human');
    expect(result?.handoffReason).toBe('agent_took_over');
    expect(sent).toEqual([{ to: '573001112233', text: 'Hola, soy Laura de recepción.' }]);
    const stored = await conversations.findById('conv-1');
    expect(stored?.messages.at(-1)).toEqual({ author: 'agent', text: 'Hola, soy Laura de recepción.', at: now });
  });

  it('keeps the original handoff reason when a human already owns the conversation', async () => {
    const { reply, conversations } = await setup();
    const conversation = (await conversations.findById('conv-1'))!;
    conversation.handOff('customer_requested_human', now);
    await conversations.save(conversation);

    const result = await reply.execute({ conversationId: 'conv-1', text: 'Con gusto te ayudo.' });

    expect(result?.handoffReason).toBe('customer_requested_human');
  });

  it('returns undefined for an unknown conversation and sends nothing', async () => {
    const { reply, sent } = await setup();
    await expect(reply.execute({ conversationId: 'nope', text: 'Hola' })).resolves.toBeUndefined();
    expect(sent).toEqual([]);
  });
});

describe('ReplyAsAgent with inbound messages', () => {
  it('keeps every message when staff and the patient write at the same time', async () => {
    const { reply, conversations, lock } = await setup();
    // An inbound handler that, like HandleInboundMessage, reads, yields and saves under the same lock.
    const inbound = (text: string) =>
      lock.runExclusive('573001112233', async () => {
        const conversation = (await conversations.findByPhone('573001112233'))!;
        await new Promise((resolve) => setTimeout(resolve, 1));
        conversation.receive(text, now);
        await conversations.save(conversation);
      });

    await Promise.all([
      inbound('uno'),
      reply.execute({ conversationId: 'conv-1', text: 'Hola, soy Laura.' }),
      inbound('dos'),
      reply.execute({ conversationId: 'conv-1', text: '¿En qué te ayudo?' }),
    ]);

    const texts = (await conversations.findById('conv-1'))!.messages.map((m) => m.text);
    expect(texts).toEqual(expect.arrayContaining(['Hola', 'uno', 'dos', 'Hola, soy Laura.', '¿En qué te ayudo?']));
    expect(texts).toHaveLength(5);
  });
});

describe('ReturnToBot', () => {
  it('gives the conversation back to the bot', async () => {
    const { reply, returnToBot } = await setup();
    await reply.execute({ conversationId: 'conv-1', text: 'Listo, te devuelvo al asistente.' });

    const result = await returnToBot.execute('conv-1');

    expect(result?.status).toBe('bot');
    expect(result?.handoffReason).toBeUndefined();
  });

  it('returns undefined for an unknown conversation', async () => {
    const { returnToBot } = await setup();
    await expect(returnToBot.execute('nope')).resolves.toBeUndefined();
  });
});
