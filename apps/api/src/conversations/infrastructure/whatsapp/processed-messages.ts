export const PROCESSED_MESSAGES = Symbol('PROCESSED_MESSAGES');

/** Remembers handled WhatsApp message ids, because Meta redelivers webhooks it thinks were not received. */
export interface ProcessedMessages {
  /** Returns true the first time an id is marked, false for a redelivery. Must be atomic. */
  markIfNew(id: string): Promise<boolean>;
}

/** Development adapter: bounded, per process, forgotten on restart. */
export class InMemoryProcessedMessages implements ProcessedMessages {
  private readonly ids = new Set<string>();

  constructor(private readonly capacity = 10_000) {}

  async markIfNew(id: string): Promise<boolean> {
    if (this.ids.has(id)) return false;
    this.ids.add(id);
    if (this.ids.size > this.capacity) this.ids.delete(this.ids.values().next().value!);
    return true;
  }
}
