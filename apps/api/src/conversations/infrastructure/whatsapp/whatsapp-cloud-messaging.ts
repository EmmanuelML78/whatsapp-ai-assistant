import type { MessagingPort, OutboundMessage } from '../../application/ports/messaging.port.js';
import type { WhatsAppConfig } from './whatsapp-config.js';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Sends text messages through the WhatsApp Cloud API (Graph API `/{phone-number-id}/messages`). */
export class WhatsAppCloudMessaging implements MessagingPort {
  private readonly url: string;
  private readonly accessToken: string;

  constructor(
    config: Pick<WhatsAppConfig, 'accessToken' | 'phoneNumberId' | 'graphVersion'>,
    private readonly fetch: Fetch = globalThis.fetch,
  ) {
    if (!config.accessToken || !config.phoneNumberId) {
      throw new Error('WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required to send WhatsApp messages');
    }
    this.accessToken = config.accessToken;
    this.url = `https://graph.facebook.com/${config.graphVersion}/${config.phoneNumberId}/messages`;
  }

  async send({ to, text }: OutboundMessage): Promise<void> {
    const response = await this.fetch(this.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { preview_url: false, body: text },
      }),
    });
    if (!response.ok) {
      // The error body can echo request details; keep only the status in the message.
      throw new Error(`WhatsApp send failed with status ${response.status}`);
    }
  }
}
