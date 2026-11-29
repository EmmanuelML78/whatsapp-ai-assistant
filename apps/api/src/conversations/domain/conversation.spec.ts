import { Conversation } from './conversation.js';

const t0 = new Date('2026-12-01T14:00:00Z');
const t1 = new Date('2026-12-01T14:01:00Z');

describe('Conversation', () => {
  it('starts handled by the bot with no messages', () => {
    const conversation = Conversation.start('c-1', '573001112233', t0);

    expect(conversation.status).toBe('bot');
    expect(conversation.messages).toEqual([]);
    expect(conversation.customerPhone).toBe('573001112233');
  });

  it('records customer and bot messages in order and tracks the last activity', () => {
    const conversation = Conversation.start('c-1', '573001112233', t0);

    conversation.receive('Hola', t0);
    conversation.replyAsBot('¡Hola! ¿En qué te ayudo?', t1);

    expect(conversation.messages).toEqual([
      { author: 'customer', text: 'Hola', at: t0 },
      { author: 'bot', text: '¡Hola! ¿En qué te ayudo?', at: t1 },
    ]);
    expect(conversation.lastActivityAt).toEqual(t1);
  });

  it('hands off to a human, keeps the reason and refuses further bot replies', () => {
    const conversation = Conversation.start('c-1', '573001112233', t0);

    conversation.handOff('customer_requested_human', t1);

    expect(conversation.status).toBe('human');
    expect(conversation.handoffReason).toBe('customer_requested_human');
    expect(() => conversation.replyAsBot('hi', t1)).toThrow('Conversation is handled by a human');
  });

  it('lets a human agent reply after the handoff and return control to the bot', () => {
    const conversation = Conversation.start('c-1', '573001112233', t0);
    conversation.handOff('assistant_unsure', t0);

    conversation.replyAsAgent('Hola, soy Laura de recepción', t1);
    conversation.returnToBot(t1);

    expect(conversation.messages.at(-1)).toEqual({ author: 'agent', text: 'Hola, soy Laura de recepción', at: t1 });
    expect(conversation.status).toBe('bot');
    expect(conversation.handoffReason).toBeUndefined();
  });

  it('ignores empty inbound text', () => {
    const conversation = Conversation.start('c-1', '573001112233', t0);

    expect(() => conversation.receive('   ', t0)).toThrow('Message text cannot be empty');
  });
});
