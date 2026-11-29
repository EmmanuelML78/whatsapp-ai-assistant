import { describe, expect, it, vi } from 'vitest';
import { WhatsAppCloudMessaging } from './whatsapp-cloud-messaging.js';

const config = { accessToken: 'token-1', phoneNumberId: '1065', graphVersion: 'v27.0' };

describe('WhatsAppCloudMessaging', () => {
  it('sends a text message through the Cloud API', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"messages":[{"id":"wamid.9"}]}', { status: 200 }));

    await new WhatsAppCloudMessaging(config, fetch).send({ to: '573001112233', text: 'Hola' });

    expect(fetch).toHaveBeenCalledWith('https://graph.facebook.com/v27.0/1065/messages', {
      method: 'POST',
      headers: { authorization: 'Bearer token-1', 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: '573001112233',
        type: 'text',
        text: { preview_url: false, body: 'Hola' },
      }),
    });
  });

  it('fails when the Cloud API rejects the message', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"error":{"message":"Invalid token"}}', { status: 401 }));

    await expect(new WhatsAppCloudMessaging(config, fetch).send({ to: '57300', text: 'Hola' })).rejects.toThrow(
      'WhatsApp send failed with status 401',
    );
  });

  it('refuses to start without credentials', () => {
    expect(() => new WhatsAppCloudMessaging({ ...config, accessToken: undefined }, vi.fn())).toThrow(
      'WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required',
    );
  });
});
