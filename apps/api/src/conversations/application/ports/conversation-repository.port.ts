import type { Conversation } from '../../domain/conversation.js';

export const CONVERSATION_REPOSITORY = Symbol('CONVERSATION_REPOSITORY');

export interface ConversationRepository {
  findById(id: string): Promise<Conversation | undefined>;
  findByPhone(customerPhone: string): Promise<Conversation | undefined>;
  save(conversation: Conversation): Promise<void>;
  findAll(): Promise<Conversation[]>;
}
