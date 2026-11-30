import { describe, expect, it } from 'vitest';
import { sampleClinic } from './sample-clinic.js';

const morning = new Date('2026-12-01T15:00:00Z'); // 10:00 a. m. in Bogotá
const afternoon = new Date('2026-12-01T20:30:00Z'); // 3:30 p. m. in Bogotá

describe('sample clinic messages', () => {
  it('confirms an appointment with a single final period after "a. m."', () => {
    const text = sampleClinic.messages.appointmentConfirmed('Ana', morning);
    expect(text).toMatch(/10:00\sa\.\sm\.$/);
    expect(text).not.toContain('..');
  });

  it('lists alternatives without doubled periods', () => {
    const text = sampleClinic.messages.appointmentUnavailable([morning, afternoon]);
    expect(text).not.toContain('..');
    expect(text).toContain('¿Cuál prefieres?');
  });
});
