import { join } from 'node:path';
import type { PgAsyncDatabase } from 'drizzle-orm/pg-core';

/** Any Drizzle PostgreSQL database: node-postgres in production, PGlite in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = PgAsyncDatabase<any>;

export const DATABASE = Symbol('DATABASE');

/** Generated SQL migrations (apps/api/drizzle), resolved from this file so it works from src and dist. */
export const MIGRATIONS_FOLDER = join(import.meta.dirname, '..', '..', 'drizzle');

/** Drizzle wraps the driver's error: walk the causes for PostgreSQL's unique_violation. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23505') return true;
  }
  return false;
}
