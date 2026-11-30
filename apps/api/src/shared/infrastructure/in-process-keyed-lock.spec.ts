import { describe, expect, it } from 'vitest';
import { InProcessKeyedLock } from './in-process-keyed-lock.js';

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

describe('InProcessKeyedLock', () => {
  it('runs work for the same key one at a time, in order', async () => {
    const lock = new InProcessKeyedLock();
    const events: string[] = [];
    const job = (name: string) => async () => {
      events.push(`start ${name}`);
      await tick();
      events.push(`end ${name}`);
      return name;
    };

    await expect(Promise.all([lock.runExclusive('k', job('a')), lock.runExclusive('k', job('b'))])).resolves.toEqual(['a', 'b']);
    expect(events).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('keeps going after a failed run and passes the error to its caller', async () => {
    const lock = new InProcessKeyedLock();
    const failed = lock.runExclusive('k', async () => {
      throw new Error('boom');
    });
    const next = lock.runExclusive('k', async () => 'ok');

    await expect(failed).rejects.toThrow('boom');
    await expect(next).resolves.toBe('ok');
  });

  it('runs different keys in parallel', async () => {
    const lock = new InProcessKeyedLock();
    const events: string[] = [];
    const job = (name: string) => async () => {
      events.push(`start ${name}`);
      await tick();
      events.push(`end ${name}`);
    };

    await Promise.all([lock.runExclusive('a', job('a')), lock.runExclusive('b', job('b'))]);
    expect(events.slice(0, 2)).toEqual(['start a', 'start b']);
  });
});
