import { describe, expect, it } from 'vitest';
import { InMemoryProcessedMessages, type ProcessedMessages } from './processed-messages.js';
import { PostgresProcessedMessages } from '../postgres/postgres-processed-messages.js';
import { createTestDatabase } from '../../../database/testing.js';

const adapters: [string, () => Promise<ProcessedMessages>][] = [
  ['InMemoryProcessedMessages', async () => new InMemoryProcessedMessages()],
  ['PostgresProcessedMessages', async () => new PostgresProcessedMessages(await createTestDatabase())],
];

describe.each(adapters)('%s', (_name, create) => {
  it('marks a message id only the first time', async () => {
    const store = await create();
    await expect(store.markIfNew('wamid.1')).resolves.toBe(true);
    await expect(store.markIfNew('wamid.1')).resolves.toBe(false);
    await expect(store.markIfNew('wamid.2')).resolves.toBe(true);
  });

  it('accepts only one of several concurrent marks of the same id', async () => {
    const store = await create();
    const results = await Promise.all([1, 2, 3, 4].map(() => store.markIfNew('wamid.9')));
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

describe('InMemoryProcessedMessages', () => {
  it('forgets the oldest ids beyond its capacity', async () => {
    const store = new InMemoryProcessedMessages(2);
    await store.markIfNew('a');
    await store.markIfNew('b');
    await store.markIfNew('c');
    await expect(store.markIfNew('a')).resolves.toBe(true);
    await expect(store.markIfNew('c')).resolves.toBe(false);
  });
});
