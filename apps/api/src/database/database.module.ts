import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { MIGRATIONS_FOLDER, type Database } from './database.js';

/**
 * The configured database, or none when PERSISTENCE=memory.
 * Repositories pick their adapter from it, so one setting switches every feature.
 */
export class DatabaseConnection implements OnApplicationShutdown {
  constructor(
    readonly db: Database | undefined,
    private readonly close: () => Promise<void> = async () => {},
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await this.close();
  }
}

export async function openDatabase(env: Record<string, string | undefined>): Promise<DatabaseConnection> {
  const persistence = env.PERSISTENCE ?? 'memory';
  if (persistence === 'memory') return new DatabaseConnection(undefined);
  if (persistence !== 'postgres') throw new Error(`Unknown PERSISTENCE "${persistence}". Use "memory" or "postgres".`);
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required when PERSISTENCE=postgres');

  const db = drizzle({ connection: env.DATABASE_URL });
  // Single instance: migrate at startup. With several instances, run `drizzle-kit migrate` as a release step instead.
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return new DatabaseConnection(db, () => db.$client.end());
}

@Module({
  providers: [{ provide: DatabaseConnection, useFactory: () => openDatabase(process.env) }],
  exports: [DatabaseConnection],
})
export class DatabaseModule {}
