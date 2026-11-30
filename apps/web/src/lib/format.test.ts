import { describe, expect, it } from 'vitest';
import { formatPhone, formatRate, reasonLabel, sortForInbox, timeAgo } from './format';
import type { Conversation } from './types';

const conversation = (id: string, status: 'bot' | 'human', lastActivityAt: string): Conversation => ({
  id,
  customerPhone: '573001112233',
  status,
  messages: [],
  startedAt: lastActivityAt,
  lastActivityAt,
});

describe('formatPhone', () => {
  it('groups a Colombian mobile number', () => {
    expect(formatPhone('573001112233')).toBe('+57 300 111 2233');
  });

  it('leaves other numbers readable with a plus sign', () => {
    expect(formatPhone('14155550100')).toBe('+14155550100');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-11-30T15:00:00Z');

  it('says minutes, hours and days in Spanish', () => {
    expect(timeAgo('2026-11-30T14:55:00Z', now)).toBe('hace 5 minutos');
    expect(timeAgo('2026-11-30T12:00:00Z', now)).toBe('hace 3 horas');
    expect(timeAgo('2026-11-28T15:00:00Z', now)).toBe('hace 2 días');
  });

  it('says now for the last minute', () => {
    expect(timeAgo('2026-11-30T14:59:40Z', now)).toBe('ahora');
  });
});

describe('reasonLabel', () => {
  it('explains why a person owns the conversation', () => {
    expect(reasonLabel('customer_requested_human')).toBe('Pidió hablar con una persona');
    expect(reasonLabel('assistant_unsure')).toBe('El asistente no supo responder');
    expect(reasonLabel('assistant_error')).toBe('El asistente falló');
    expect(reasonLabel('agent_took_over')).toBe('Lo atendió el equipo');
    expect(reasonLabel(undefined)).toBe('');
  });
});

describe('formatRate', () => {
  it('formats a share as a percentage, or a dash before any reply', () => {
    expect(formatRate(0.75)).toBe('75%');
    expect(formatRate(null)).toBe('—');
  });
});

describe('sortForInbox', () => {
  it('puts conversations waiting for a person first, then the most recent', () => {
    const sorted = sortForInbox([
      conversation('bot-new', 'bot', '2026-11-30T14:00:00Z'),
      conversation('human-old', 'human', '2026-11-29T10:00:00Z'),
      conversation('bot-old', 'bot', '2026-11-29T09:00:00Z'),
      conversation('human-new', 'human', '2026-11-30T13:00:00Z'),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(['human-new', 'human-old', 'bot-new', 'bot-old']);
  });
});
