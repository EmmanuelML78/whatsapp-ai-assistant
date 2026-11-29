export const MESSAGING = Symbol('MESSAGING');

export interface OutboundMessage {
  to: string;
  text: string;
}

/** Delivers messages to the customer's channel (WhatsApp in production). */
export interface MessagingPort {
  send(message: OutboundMessage): Promise<void>;
}
