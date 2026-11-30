import { describe, expect, it } from 'vitest';
import { openDatabase } from './database.module.js';

describe('openDatabase', () => {
  it('uses no database by default', async () => {
    await expect(openDatabase({})).resolves.toMatchObject({ db: undefined });
  });

  it('requires DATABASE_URL for postgres', async () => {
    await expect(openDatabase({ PERSISTENCE: 'postgres' })).rejects.toThrow('DATABASE_URL is required when PERSISTENCE=postgres');
  });

  it('rejects an unknown persistence', async () => {
    await expect(openDatabase({ PERSISTENCE: 'mongo' })).rejects.toThrow('Unknown PERSISTENCE "mongo"');
  });
});
