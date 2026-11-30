// Shapes returned by the API (JSON, so dates are ISO strings).

export type Author = 'customer' | 'bot' | 'agent';
export type HandoffReason = 'customer_requested_human' | 'assistant_unsure' | 'assistant_error' | 'agent_took_over';

export interface Message {
  author: Author;
  text: string;
  at: string;
}

export interface Conversation {
  id: string;
  customerPhone: string;
  status: 'bot' | 'human';
  handoffReason?: HandoffReason;
  messages: Message[];
  startedAt: string;
  lastActivityAt: string;
}

export interface Metrics {
  conversations: { total: number; activeLast24h: number; waitingForHuman: number };
  handoffsByReason: Partial<Record<HandoffReason, number>>;
  messages: Record<Author, number>;
  automationRate: number | null;
  appointments: { total: number; upcoming: number };
}
