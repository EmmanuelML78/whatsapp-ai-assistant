import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { MIGRATIONS_FOLDER, type Database } from './database.js';

/** A fresh in-process PostgreSQL (PGlite) with the real migrations applied. */
export async function createTestDatabase(): Promise<Database> {
  const db = drizzle({ client: new PGlite() });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}
