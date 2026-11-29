import { RuleBasedAssistant } from './rule-based-assistant.js';
import { sampleClinic } from '../../clinic/sample-clinic.js';
import type { Message } from '../domain/conversation.js';

const now = new Date('2026-11-30T13:00:00Z');
const assistant = new RuleBasedAssistant();
const ask = (text: string, history: Message[] = []) =>
  assistant.decide({ clinic: sampleClinic, now, history: [...history, { author: 'customer', text, at: now }] });

describe('RuleBasedAssistant (offline demo assistant)', () => {
  it('greets the customer', async () => {
    expect(await ask('Hola')).toEqual({ kind: 'reply', text: sampleClinic.messages.greeting });
  });

  it('answers a FAQ by keyword', async () => {
    expect(await ask('¿Cuál es el horario de atención?')).toEqual({
      kind: 'reply',
      text: sampleClinic.faq[0].answer,
    });
  });

  it('turns a booking request with date, time and name into a booking decision in clinic local time', async () => {
    expect(await ask('Quiero agendar una cita el 2026-12-01 09:30, mi nombre es Ana Gómez')).toEqual({
      kind: 'book_appointment',
      customerName: 'Ana Gómez',
      start: new Date('2026-12-01T09:30:00-05:00'),
    });
  });

  it('asks for the missing details when the booking request is incomplete', async () => {
    const decision = await ask('Quiero una cita');
    expect(decision.kind).toBe('reply');
    expect(decision.kind === 'reply' && decision.text).toContain('AAAA-MM-DD HH:MM');
  });

  it('hands off when the customer asks for a person', async () => {
    expect(await ask('Quiero hablar con una persona')).toEqual({ kind: 'handoff', reason: 'customer_requested_human' });
  });

  it('hands off when it does not know the answer', async () => {
    expect(await ask('¿Aceptan pago con criptomonedas?')).toEqual({ kind: 'handoff', reason: 'assistant_unsure' });
  });
});
