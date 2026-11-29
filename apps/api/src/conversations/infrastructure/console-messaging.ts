import { Logger } from '@nestjs/common';
import type { MessagingPort, OutboundMessage } from '../application/ports/messaging.port.js';

/** Development adapter: logs outbound messages instead of sending them to WhatsApp. */
export class ConsoleMessaging implements MessagingPort {
  private readonly logger = new Logger('ConsoleMessaging');

  async send(message: OutboundMessage): Promise<void> {
    this.logger.log(`→ ${message.to}: ${message.text}`);
  }
}
