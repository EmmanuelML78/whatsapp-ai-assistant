import type { ConversationSnapshot } from '../domain/conversation.js';
import type { ConversationRepository } from './ports/conversation-repository.port.js';
import type { MessagingPort } from './ports/messaging.port.js';
import type { KeyedLock } from '../../shared/application/keyed-lock.port.js';
import type { Runtime } from '../../shared/application/runtime.port.js';

/**
 * A clinic staff member answers from the admin panel. Answering takes the conversation over,
 * so the bot stops replying until someone gives it back.
 * Runs under the same per-customer lock as inbound messages, so neither overwrites the other.
 */
export class ReplyAsAgent {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly messaging: MessagingPort,
    private readonly runtime: Runtime,
    private readonly customerLock: KeyedLock,
  ) {}

  async execute(input: { conversationId: string; text: string }): Promise<ConversationSnapshot | undefined> {
    const found = await this.conversations.findById(input.conversationId);
    if (!found) return undefined;

    return this.customerLock.runExclusive(found.customerPhone, async () => {
      // Reload inside the lock: an inbound message may have been saved since the first read.
      const conversation = (await this.conversations.findById(input.conversationId))!;
      const now = this.runtime.now();
      if (conversation.status === 'bot') conversation.handOff('agent_took_over', now);
      conversation.replyAsAgent(input.text, now);
      await this.conversations.save(conversation);
      await this.messaging.send({ to: conversation.customerPhone, text: input.text.trim() });
      return conversation.toSnapshot();
    });
  }
}

/** Gives a conversation back to the assistant. */
export class ReturnToBot {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly runtime: Runtime,
    private readonly customerLock: KeyedLock,
  ) {}

  async execute(conversationId: string): Promise<ConversationSnapshot | undefined> {
    const found = await this.conversations.findById(conversationId);
    if (!found) return undefined;

    return this.customerLock.runExclusive(found.customerPhone, async () => {
      const conversation = (await this.conversations.findById(conversationId))!;
      conversation.returnToBot(this.runtime.now());
      await this.conversations.save(conversation);
      return conversation.toSnapshot();
    });
  }
}
