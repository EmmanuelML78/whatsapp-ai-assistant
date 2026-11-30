import { join } from 'node:path';
import type { PgAsyncDatabase } from 'drizzle-orm/pg-core';

/** Any Drizzle PostgreSQL database: node-postgres in production, PGlite in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = PgAsyncDatabase<any>;

export const DATABASE = Symbol('DATABASE');

/** Generated SQL migrations (apps/api/drizzle), resolved from this file so it works from src and dist. */
export const MIGRATIONS_FOLDER = join(import.meta.dirname, '..', '..', 'drizzle');
