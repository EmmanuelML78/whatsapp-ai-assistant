export const KEYED_LOCK = Symbol('KEYED_LOCK');

/** Runs work for the same key one at a time, in arrival order; different keys run in parallel. */
export interface KeyedLock {
  runExclusive<T>(key: string, work: () => Promise<T>): Promise<T>;
}
