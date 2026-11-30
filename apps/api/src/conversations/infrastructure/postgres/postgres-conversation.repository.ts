import { desc, eq } from 'drizzle-orm';
import type { ConversationRepository } from '../../application/ports/conversation-repository.port.js';
import { Conversation, type ConversationSnapshot } from '../../domain/conversation.js';
import type { Database } from '../../../database/database.js';
import { conversations, type StoredMessage } from './conversations.table.js';

type Row = typeof conversations.$inferSelect;

const toSnapshot = (row: Row): ConversationSnapshot => ({
  id: row.id,
  customerPhone: row.customerPhone,
  status: row.status,
  ...(row.handoffReason ? { handoffReason: row.handoffReason } : {}),
  messages: row.messages.map((m) => ({ author: m.author, text: m.text, at: new Date(m.at) })),
  startedAt: row.startedAt,
  lastActivityAt: row.lastActivityAt,
});

export class PostgresConversationRepository implements ConversationRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<Conversation | undefined> {
    const [row] = await this.db.select().from(conversations).where(eq(conversations.id, id)).limit(1);
    return row ? Conversation.restore(toSnapshot(row)) : undefined;
  }

  async findByPhone(customerPhone: string): Promise<Conversation | undefined> {
    const [row] = await this.db.select().from(conversations).where(eq(conversations.customerPhone, customerPhone)).limit(1);
    return row ? Conversation.restore(toSnapshot(row)) : undefined;
  }

  async save(conversation: Conversation): Promise<void> {
    const s = conversation.toSnapshot();
    const values = {
      id: s.id,
      customerPhone: s.customerPhone,
      status: s.status,
      handoffReason: s.handoffReason ?? null,
      messages: s.messages.map((m): StoredMessage => ({ author: m.author, text: m.text, at: m.at.toISOString() })),
      startedAt: s.startedAt,
      lastActivityAt: s.lastActivityAt,
    };
    const { id: _id, customerPhone: _phone, ...changes } = values;
    await this.db.insert(conversations).values(values).onConflictDoUpdate({ target: conversations.id, set: changes });
  }

  async findAll(): Promise<Conversation[]> {
    const rows = await this.db.select().from(conversations).orderBy(desc(conversations.lastActivityAt));
    return rows.map((row) => Conversation.restore(toSnapshot(row)));
  }
}
