import { describe, expect, it } from 'vitest';
import { ConsoleMessaging } from './console-messaging.js';
import { createMessaging } from './messaging.factory.js';
import { WhatsAppCloudMessaging } from './whatsapp/whatsapp-cloud-messaging.js';

const whatsapp = { accessToken: 't', phoneNumberId: '1', graphVersion: 'v27.0' };

describe('createMessaging', () => {
  it('logs to the console by default', () => {
    expect(createMessaging({}, whatsapp)).toBeInstanceOf(ConsoleMessaging);
  });

  it('sends through WhatsApp when MESSAGING_PROVIDER=whatsapp', () => {
    expect(createMessaging({ MESSAGING_PROVIDER: 'whatsapp' }, whatsapp)).toBeInstanceOf(WhatsAppCloudMessaging);
  });

  it('rejects an unknown provider', () => {
    expect(() => createMessaging({ MESSAGING_PROVIDER: 'sms' }, whatsapp)).toThrow('Unknown MESSAGING_PROVIDER "sms"');
  });
});
