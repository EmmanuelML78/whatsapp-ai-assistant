import type { KeyedLock } from '../application/keyed-lock.port.js';

/**
 * Serializes work per key inside one process by chaining promises.
 * Enough for a single API instance; several instances need a shared lock (e.g. a Postgres advisory lock or @nestjs/locks).
 */
export class InProcessKeyedLock implements KeyedLock {
  private readonly tails = new Map<string, Promise<unknown>>();

  async runExclusive<T>(key: string, work: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const run = previous.then(work, work);
    // The next caller waits for this run whether it succeeds or fails.
    const tail = run.catch(() => undefined);
    this.tails.set(key, tail);
    try {
      return await run;
    } finally {
      // Drop the entry once nobody queued behind us, so idle keys do not accumulate.
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}
