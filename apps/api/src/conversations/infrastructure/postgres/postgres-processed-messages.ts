import type { Database } from '../../../database/database.js';
import type { ProcessedMessages } from '../whatsapp/processed-messages.js';
import { processedMessages } from './conversations.table.js';

export class PostgresProcessedMessages implements ProcessedMessages {
  constructor(private readonly db: Database) {}

  async markIfNew(id: string): Promise<boolean> {
    const inserted = await this.db
      .insert(processedMessages)
      .values({ id })
      .onConflictDoNothing({ target: processedMessages.id })
      .returning({ id: processedMessages.id });
    return inserted.length === 1;
  }
}
