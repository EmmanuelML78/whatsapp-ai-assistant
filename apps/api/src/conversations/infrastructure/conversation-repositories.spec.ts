import { conversationRepositoryContract } from './conversation-repository.contract.js';
import { InMemoryConversationRepository } from './in-memory-conversation.repository.js';
import { PostgresConversationRepository } from './postgres/postgres-conversation.repository.js';
import { createTestDatabase } from '../../database/testing.js';

conversationRepositoryContract('InMemoryConversationRepository', async () => new InMemoryConversationRepository());
conversationRepositoryContract('PostgresConversationRepository', async () => new PostgresConversationRepository(await createTestDatabase()));
