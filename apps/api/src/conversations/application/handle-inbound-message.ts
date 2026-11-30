import { Conversation, type ConversationStatus, type HandoffReason } from '../domain/conversation.js';
import type { ConversationRepository } from './ports/conversation-repository.port.js';
import type { AssistantPort } from './ports/assistant.port.js';
import type { MessagingPort } from './ports/messaging.port.js';
import type { BookAppointment } from '../../appointments/application/book-appointment.js';
import type { ClinicProfile } from '../../clinic/clinic-profile.js';
import type { Runtime } from '../../shared/application/runtime.port.js';
import type { KeyedLock } from '../../shared/application/keyed-lock.port.js';

export interface InboundMessage {
  from: string;
  text: string;
}

export interface HandleInboundMessageResult {
  conversationId: string;
  status: ConversationStatus;
  /** Text sent back to the customer, if any. Undefined while a human owns the conversation. */
  reply?: string;
}

/**
 * Core use case: a customer wrote to the clinic.
 * The assistant decides; this use case applies the decision, replies, and persists the conversation.
 */
export class HandleInboundMessage {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly assistant: AssistantPort,
    private readonly messaging: MessagingPort,
    private readonly bookAppointment: BookAppointment,
    private readonly clinic: ClinicProfile,
    private readonly runtime: Runtime,
    private readonly customerLock: KeyedLock,
  ) {}

  /** Messages from one customer are handled one at a time, so none is lost to a concurrent save. */
  execute(input: InboundMessage): Promise<HandleInboundMessageResult> {
    return this.customerLock.runExclusive(input.from, () => this.handle(input));
  }

  private async handle(input: InboundMessage): Promise<HandleInboundMessageResult> {
    const now = this.runtime.now();
    const conversation =
      (await this.conversations.findByPhone(input.from)) ?? Conversation.start(this.runtime.nextId(), input.from, now);
    conversation.receive(input.text, now);

    if (conversation.status === 'human') {
      await this.conversations.save(conversation);
      return { conversationId: conversation.id, status: 'human', reply: undefined };
    }

    const outcome = await this.decide(conversation, now);
    // The bot sends its last message (including the handoff notice) before a human takes over.
    conversation.replyAsBot(outcome.reply, now);
    if (outcome.handoff) conversation.handOff(outcome.handoff, now);
    await this.conversations.save(conversation);
    await this.messaging.send({ to: conversation.customerPhone, text: outcome.reply });

    return { conversationId: conversation.id, status: conversation.status, reply: outcome.reply };
  }

  private async decide(conversation: Conversation, now: Date): Promise<{ reply: string; handoff?: HandoffReason }> {
    const { messages } = this.clinic;
    let decision;
    try {
      decision = await this.assistant.decide({ clinic: this.clinic, history: conversation.messages, now });
    } catch {
      return { reply: messages.handoff, handoff: 'assistant_error' };
    }

    switch (decision.kind) {
      case 'reply':
        return { reply: decision.text };
      case 'handoff':
        return { reply: messages.handoff, handoff: decision.reason };
      case 'book_appointment': {
        const result = await this.bookAppointment.execute({
          customerPhone: conversation.customerPhone,
          customerName: decision.customerName,
          start: decision.start,
        });
        if (result.ok) {
          return { reply: messages.appointmentConfirmed(result.appointment.customerName, result.appointment.start) };
        }
        if (result.reason === 'missing_customer_name') return { reply: messages.missingCustomerName };
        return {
          reply: messages.appointmentUnavailable(result.alternatives),
          handoff: result.alternatives.length === 0 ? 'assistant_unsure' : undefined,
        };
      }
    }
  }
}
