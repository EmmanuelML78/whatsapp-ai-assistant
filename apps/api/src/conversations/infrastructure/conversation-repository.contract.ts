import { beforeEach, describe, expect, it } from 'vitest';
import type { ConversationRepository } from '../application/ports/conversation-repository.port.js';
import { Conversation } from '../domain/conversation.js';

const at = (minute: number) => new Date(Date.UTC(2026, 10, 30, 13, minute));

/** Behaviour every ConversationRepository adapter must have. */
export function conversationRepositoryContract(name: string, create: () => Promise<ConversationRepository>) {
  describe(`${name} (ConversationRepository contract)`, () => {
    let repo: ConversationRepository;
    beforeEach(async () => {
      repo = await create();
    });

    it('returns undefined for an unknown phone', async () => {
      await expect(repo.findByPhone('570000000000')).resolves.toBeUndefined();
    });

    it('round-trips a conversation with its messages and handoff', async () => {
      const conversation = Conversation.start('conv-1', '573001112233', at(0));
      conversation.receive('Hola', at(1));
      conversation.replyAsBot('Hola, soy el asistente.', at(1));
      await repo.save(conversation);

      conversation.receive('Quiero hablar con una persona', at(2));
      conversation.replyAsBot('Te comunico con el equipo.', at(2));
      conversation.handOff('customer_requested_human', at(2));
      await repo.save(conversation);

      const found = await repo.findByPhone('573001112233');
      expect(found?.toSnapshot()).toEqual(conversation.toSnapshot());
    });

    it('finds a conversation by id', async () => {
      const conversation = Conversation.start('conv-x', '573001110000', at(0));
      conversation.receive('Hola', at(1));
      await repo.save(conversation);

      expect((await repo.findById('conv-x'))?.toSnapshot()).toEqual(conversation.toSnapshot());
      await expect(repo.findById('missing')).resolves.toBeUndefined();
    });

    it('lists conversations by most recent activity first', async () => {
      const older = Conversation.start('conv-a', '573000000001', at(0));
      older.receive('Hola', at(1));
      const newer = Conversation.start('conv-b', '573000000002', at(0));
      newer.receive('Hola', at(5));
      await repo.save(older);
      await repo.save(newer);

      expect((await repo.findAll()).map((c) => c.id)).toEqual(['conv-b', 'conv-a']);
    });
  });
}
