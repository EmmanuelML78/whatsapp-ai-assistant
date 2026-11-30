export type Author = 'customer' | 'bot' | 'agent';
export type ConversationStatus = 'bot' | 'human';
export type HandoffReason = 'customer_requested_human' | 'assistant_unsure' | 'assistant_error' | 'agent_took_over';

export interface Message {
  author: Author;
  text: string;
  at: Date;
}

export interface ConversationSnapshot {
  id: string;
  customerPhone: string;
  status: ConversationStatus;
  handoffReason?: HandoffReason;
  messages: Message[];
  startedAt: Date;
  lastActivityAt: Date;
}

/**
 * A WhatsApp conversation with one customer.
 * Invariant: while a human owns the conversation (status "human"), the bot cannot reply.
 */
export class Conversation {
  private constructor(private state: ConversationSnapshot) {}

  static start(id: string, customerPhone: string, at: Date): Conversation {
    return new Conversation({ id, customerPhone, status: 'bot', messages: [], startedAt: at, lastActivityAt: at });
  }

  static restore(snapshot: ConversationSnapshot): Conversation {
    return new Conversation({ ...snapshot, messages: snapshot.messages.map((m) => ({ ...m })) });
  }

  get id(): string {
    return this.state.id;
  }
  get customerPhone(): string {
    return this.state.customerPhone;
  }
  get status(): ConversationStatus {
    return this.state.status;
  }
  get handoffReason(): HandoffReason | undefined {
    return this.state.handoffReason;
  }
  get messages(): readonly Message[] {
    return this.state.messages;
  }
  get lastActivityAt(): Date {
    return this.state.lastActivityAt;
  }

  receive(text: string, at: Date): void {
    this.append('customer', text, at);
  }

  replyAsBot(text: string, at: Date): void {
    if (this.state.status === 'human') throw new Error('Conversation is handled by a human');
    this.append('bot', text, at);
  }

  replyAsAgent(text: string, at: Date): void {
    this.append('agent', text, at);
  }

  handOff(reason: HandoffReason, at: Date): void {
    this.state.status = 'human';
    this.state.handoffReason = reason;
    this.state.lastActivityAt = at;
  }

  returnToBot(at: Date): void {
    this.state.status = 'bot';
    this.state.handoffReason = undefined;
    this.state.lastActivityAt = at;
  }

  toSnapshot(): ConversationSnapshot {
    return { ...this.state, messages: this.state.messages.map((m) => ({ ...m })) };
  }

  private append(author: Author, text: string, at: Date): void {
    const trimmed = text.trim();
    if (!trimmed) throw new Error('Message text cannot be empty');
    this.state.messages.push({ author, text: trimmed, at });
    this.state.lastActivityAt = at;
  }
}
