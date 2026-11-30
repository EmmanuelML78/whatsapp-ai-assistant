import { Conversation, type ConversationSnapshot } from '../domain/conversation.js';
import type { ConversationRepository } from '../application/ports/conversation-repository.port.js';

/** Development/test adapter. Stores snapshots so callers cannot mutate persisted state by reference. */
export class InMemoryConversationRepository implements ConversationRepository {
  private readonly byPhone = new Map<string, ConversationSnapshot>();

  async findById(id: string): Promise<Conversation | undefined> {
    const snapshot = [...this.byPhone.values()].find((s) => s.id === id);
    return snapshot ? Conversation.restore(snapshot) : undefined;
  }

  async findByPhone(customerPhone: string): Promise<Conversation | undefined> {
    const snapshot = this.byPhone.get(customerPhone);
    return snapshot ? Conversation.restore(snapshot) : undefined;
  }

  async save(conversation: Conversation): Promise<void> {
    this.byPhone.set(conversation.customerPhone, conversation.toSnapshot());
  }

  async findAll(): Promise<Conversation[]> {
    return [...this.byPhone.values()]
      .map((s) => Conversation.restore(s))
      .sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime());
  }
}
