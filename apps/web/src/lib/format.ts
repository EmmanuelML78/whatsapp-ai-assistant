import type { Conversation, HandoffReason } from './types';

const LOCALE = 'es-CO';

export function formatPhone(phone: string): string {
  const colombianMobile = /^57(3\d{2})(\d{3})(\d{4})$/.exec(phone);
  return colombianMobile ? `+57 ${colombianMobile[1]} ${colombianMobile[2]} ${colombianMobile[3]}` : `+${phone}`;
}

const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'always' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  for (const [unit, size] of STEPS) {
    if (seconds >= size) return relative.format(-Math.floor(seconds / size), unit);
  }
  return 'ahora';
}

const REASONS: Record<HandoffReason, string> = {
  customer_requested_human: 'Pidió hablar con una persona',
  assistant_unsure: 'El asistente no supo responder',
  assistant_error: 'El asistente falló',
  agent_took_over: 'Lo atendió el equipo',
};

export function reasonLabel(reason: HandoffReason | undefined): string {
  return reason ? REASONS[reason] : '';
}

const percent = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 });

export function formatRate(rate: number | null): string {
  return rate === null ? '—' : percent.format(rate);
}

const timeFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: 'America/Bogota',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

/** Clock time for today's messages, date and time for older ones, in the clinic's time zone. */
export function messageTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  return now.getTime() - date.getTime() < 86_400_000 ? timeFormat.format(date) : dateTimeFormat.format(date);
}

/** Conversations a person must answer come first; within each group, the most recent first. */
export function sortForInbox(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'human' ? -1 : 1;
    return b.lastActivityAt.localeCompare(a.lastActivityAt);
  });
}
