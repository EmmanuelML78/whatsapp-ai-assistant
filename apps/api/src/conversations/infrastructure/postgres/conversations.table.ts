import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { Author } from '../../domain/conversation.js';

/** Messages are stored with the conversation: they are always read and written together. */
export interface StoredMessage {
  author: Author;
  text: string;
  at: string;
}

export const conversations = pgTable(
  'conversations',
  {
    id: text().primaryKey(),
    customerPhone: text('customer_phone').notNull().unique('conversations_customer_phone_unique'),
    status: text({ enum: ['bot', 'human'] }).notNull(),
    handoffReason: text('handoff_reason', { enum: ['customer_requested_human', 'assistant_unsure', 'assistant_error', 'agent_took_over'] }),
    messages: jsonb().$type<StoredMessage[]>().notNull(),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }).notNull(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (t) => [index('conversations_last_activity_idx').on(t.lastActivityAt)],
);

/** WhatsApp message ids already handled, so webhook redeliveries are ignored across restarts. */
export const processedMessages = pgTable('processed_messages', {
  id: text().primaryKey(),
  processedAt: timestamp('processed_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
});
