import type { ScheduleConfig } from '../appointments/domain/schedule-policy.js';

export interface FaqEntry {
  question: string;
  answer: string;
  /** Lowercase keywords used by the offline rule-based assistant. The LLM assistant reads question/answer instead. */
  keywords: string[];
}

/** Customer-facing message templates. Kept as data so each clinic can use its own language and tone. */
export interface ClinicMessages {
  greeting: string;
  handoff: string;
  appointmentConfirmed(customerName: string, start: Date): string;
  appointmentUnavailable(alternatives: Date[]): string;
  missingCustomerName: string;
}

export interface ClinicProfile {
  name: string;
  address: string;
  /** IANA time zone used to format dates for customers. Must match schedule.utcOffsetMinutes. */
  timeZone: string;
  locale: string;
  services: string[];
  faq: FaqEntry[];
  schedule: ScheduleConfig;
  messages: ClinicMessages;
}
