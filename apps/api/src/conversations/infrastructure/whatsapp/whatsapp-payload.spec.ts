import { describe, expect, it } from 'vitest';
import { extractTextMessages } from './whatsapp-payload.js';

const payload = (value: unknown) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: 'waba', changes: [{ field: 'messages', value }] }],
});

describe('extractTextMessages', () => {
  it('extracts inbound text messages', () => {
    const result = extractTextMessages(
      payload({
        messaging_product: 'whatsapp',
        messages: [{ id: 'wamid.1', from: '573001112233', timestamp: '1764514800', type: 'text', text: { body: 'Hola' } }],
      }),
    );
    expect(result).toEqual([{ id: 'wamid.1', from: '573001112233', text: 'Hola' }]);
  });

  it('ignores status updates, non-text messages and unknown payloads', () => {
    expect(extractTextMessages(payload({ statuses: [{ id: 'wamid.1', status: 'delivered' }] }))).toEqual([]);
    expect(extractTextMessages(payload({ messages: [{ id: 'wamid.2', from: '57300', type: 'image', image: {} }] }))).toEqual([]);
    expect(extractTextMessages({ hello: 'world' })).toEqual([]);
  });
});
