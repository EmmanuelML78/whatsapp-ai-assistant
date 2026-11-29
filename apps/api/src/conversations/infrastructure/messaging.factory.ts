import type { MessagingPort } from '../application/ports/messaging.port.js';
import { ConsoleMessaging } from './console-messaging.js';
import { WhatsAppCloudMessaging } from './whatsapp/whatsapp-cloud-messaging.js';
import type { WhatsAppConfig } from './whatsapp/whatsapp-config.js';

/** MESSAGING_PROVIDER=console (default) logs replies; MESSAGING_PROVIDER=whatsapp sends them through the Cloud API. */
export function createMessaging(env: Record<string, string | undefined>, whatsapp: WhatsAppConfig): MessagingPort {
  const provider = env.MESSAGING_PROVIDER ?? 'console';
  if (provider === 'console') return new ConsoleMessaging();
  if (provider === 'whatsapp') return new WhatsAppCloudMessaging(whatsapp);
  throw new Error(`Unknown MESSAGING_PROVIDER "${provider}". Use "console" or "whatsapp".`);
}
