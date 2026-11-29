import { describe, expect, it, vi } from 'vitest';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { ClaudeAssistant, type ClaudeMessagesClient } from './claude-assistant.js';
import { sampleClinic } from '../../clinic/sample-clinic.js';
import type { Message } from '../domain/conversation.js';

const now = new Date('2026-11-30T15:00:00Z'); // Monday 10:00 in Bogotá

function fakeClient(response: Partial<BetaMessage>) {
  const create = vi.fn().mockResolvedValue({ stop_reason: 'end_turn', content: [], ...response } as BetaMessage);
  const client: ClaudeMessagesClient = { beta: { messages: { create } } };
  return { client, create };
}

const history: Message[] = [
  { author: 'customer', text: 'Hola', at: now },
  { author: 'bot', text: '¡Hola! ¿En qué te ayudo?', at: now },
  { author: 'customer', text: 'Quiero una cita mañana a las 9:30, soy Ana Gómez', at: now },
];

const decide = (client: ClaudeMessagesClient) =>
  new ClaudeAssistant(client, { model: 'claude-opus-5-5' }).decide({ clinic: sampleClinic, history, now });

describe('ClaudeAssistant', () => {
  it('returns a reply when Claude answers with text', async () => {
    const { client } = fakeClient({ content: [{ type: 'text', text: 'Atendemos de 8 a 6.', citations: null }] });

    await expect(decide(client)).resolves.toEqual({ kind: 'reply', text: 'Atendemos de 8 a 6.' });
  });

  it('turns a book_appointment tool call into a booking decision in clinic local time', async () => {
    const { client } = fakeClient({
      stop_reason: 'tool_use',
      content: [
        {
          type: 'tool_use',
          id: 'toolu_1',
          name: 'book_appointment',
          input: { customer_name: 'Ana Gómez', start_local: '2026-12-01 09:30' },
        },
      ],
    } as Partial<BetaMessage>);

    await expect(decide(client)).resolves.toEqual({
      kind: 'book_appointment',
      customerName: 'Ana Gómez',
      start: new Date('2026-12-01T14:30:00Z'),
    });
  });

  it('turns a handoff_to_human tool call into a handoff decision', async () => {
    const { client } = fakeClient({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'toolu_2', name: 'handoff_to_human', input: { reason: 'customer_requested_human' } }],
    } as Partial<BetaMessage>);

    await expect(decide(client)).resolves.toEqual({ kind: 'handoff', reason: 'customer_requested_human' });
  });

  it('hands off when a tool call carries invalid input', async () => {
    const { client } = fakeClient({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'toolu_3', name: 'book_appointment', input: { customer_name: 'Ana', start_local: 'mañana' } }],
    } as Partial<BetaMessage>);

    await expect(decide(client)).resolves.toEqual({ kind: 'handoff', reason: 'assistant_unsure' });
  });

  it('hands off when Claude refuses', async () => {
    const { client } = fakeClient({ stop_reason: 'refusal', content: [] });

    await expect(decide(client)).resolves.toEqual({ kind: 'handoff', reason: 'assistant_unsure' });
  });

  it('fails when the response is cut off, so the use case records an assistant error', async () => {
    const { client } = fakeClient({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'Atendemos de', citations: null }] });

    await expect(decide(client)).rejects.toThrow(/max_tokens/);
  });

  it('sends the conversation, the clinic profile, strict tools and the current local time', async () => {
    const { client, create } = fakeClient({ content: [{ type: 'text', text: 'ok', citations: null }] });

    await decide(client);

    const params = create.mock.calls[0][0];
    expect(params.model).toBe('claude-opus-5-5');
    expect(params.fallbacks).toBe('default');
    expect(params.betas).toContain('server-side-fallback-2026-07-01');
    expect(params.system[0].text).toContain('Clínica Dental Sonrisa');
    expect(params.system[0].text).toContain('$80.000 COP');
    expect(params.system[0].cache_control).toEqual({ type: 'ephemeral' });
    expect(params.tools.map((t: { name: string; strict: boolean }) => [t.name, t.strict])).toEqual([
      ['book_appointment', true],
      ['handoff_to_human', true],
    ]);
    expect(params.messages.slice(0, 3)).toEqual([
      { role: 'user', content: 'Hola' },
      { role: 'assistant', content: '¡Hola! ¿En qué te ayudo?' },
      { role: 'user', content: 'Quiero una cita mañana a las 9:30, soy Ana Gómez' },
    ]);
    expect(params.messages.at(-1)).toEqual({ role: 'system', content: expect.stringContaining('2026-11-30 10:00 (monday)') });
  });
});
