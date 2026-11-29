/** Side effects the application layer needs from the outside world, injected so tests stay deterministic. */
export interface Runtime {
  now(): Date;
  nextId(): string;
}

export const RUNTIME = Symbol('RUNTIME');
