import type { ClinicProfile } from '../../../clinic/clinic-profile.js';
import type { HandoffReason, Message } from '../../domain/conversation.js';

export const ASSISTANT = Symbol('ASSISTANT');

/** What the assistant wants to do next. The application layer executes it; the assistant never touches state. */
export type AssistantDecision =
  | { kind: 'reply'; text: string }
  | { kind: 'book_appointment'; customerName: string; start: Date }
  | { kind: 'handoff'; reason: Extract<HandoffReason, 'customer_requested_human' | 'assistant_unsure'> };

export interface AssistantInput {
  clinic: ClinicProfile;
  history: readonly Message[];
  now: Date;
}

export interface AssistantPort {
  decide(input: AssistantInput): Promise<AssistantDecision>;
}
