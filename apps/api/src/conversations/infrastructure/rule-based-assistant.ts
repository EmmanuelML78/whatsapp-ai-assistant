import type { AssistantDecision, AssistantInput, AssistantPort } from '../application/ports/assistant.port.js';

const HUMAN_REQUEST = /\b(humano|persona|asesor|agente|recepci[oó]n)\b/i;
const BOOKING_INTENT = /\b(cita|agendar|reservar|turno)\b/i;
const GREETING = /^\s*(hola|buenas|buenos d[ií]as|buenas tardes|buenas noches)\b/i;
const DATE_TIME = /(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})/;
const NAME = /(?:mi nombre es|me llamo|a nombre de)\s+([\p{L} ]+?)\s*(?:[.,;]|$)/iu;

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

function offsetSuffix(utcOffsetMinutes: number): string {
  const sign = utcOffsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(utcOffsetMinutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/**
 * Deterministic assistant for local demos and tests without an LLM key.
 * It only reads the customer's latest message; the Claude adapter handles real conversations.
 */
export class RuleBasedAssistant implements AssistantPort {
  async decide({ clinic, history }: AssistantInput): Promise<AssistantDecision> {
    const last = [...history].reverse().find((m) => m.author === 'customer');
    const text = last?.text ?? '';

    if (HUMAN_REQUEST.test(text)) return { kind: 'handoff', reason: 'customer_requested_human' };

    if (BOOKING_INTENT.test(text)) {
      const dateTime = DATE_TIME.exec(text);
      const name = NAME.exec(text)?.[1]?.trim();
      if (!dateTime || !name) {
        return {
          kind: 'reply',
          text: 'Con gusto te agendo. Escríbeme la fecha y hora en formato AAAA-MM-DD HH:MM y tu nombre, por ejemplo: "cita 2026-12-01 09:30, mi nombre es Ana Gómez".',
        };
      }
      const [, date, hours, minutes] = dateTime;
      const start = new Date(`${date}T${hours.padStart(2, '0')}:${minutes}:00${offsetSuffix(clinic.schedule.utcOffsetMinutes)}`);
      return { kind: 'book_appointment', customerName: name, start };
    }

    const normalized = normalize(text);
    const faq = clinic.faq.find((entry) => entry.keywords.some((k) => normalized.includes(normalize(k))));
    if (faq) return { kind: 'reply', text: faq.answer };

    if (GREETING.test(text)) return { kind: 'reply', text: clinic.messages.greeting };

    return { kind: 'handoff', reason: 'assistant_unsure' };
  }
}
