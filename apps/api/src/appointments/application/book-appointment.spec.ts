import { BookAppointment } from './book-appointment.js';
import { InMemoryAppointmentRepository } from '../infrastructure/in-memory-appointment.repository.js';
import { SchedulePolicy } from '../domain/schedule-policy.js';

const policy = new SchedulePolicy({
  utcOffsetMinutes: -300,
  slotMinutes: 30,
  weeklyHours: { 2: { open: '08:00', close: '10:00' } }, // Tuesdays only
});
const now = new Date('2026-11-30T13:00:00Z');
const local = (isoLocal: string) => new Date(`${isoLocal}:00-05:00`);

function setup() {
  const repository = new InMemoryAppointmentRepository();
  let seq = 0;
  const book = new BookAppointment(repository, policy, {
    now: () => now,
    nextId: () => `apt-${++seq}`,
  });
  return { book, repository };
}

describe('BookAppointment', () => {
  it('books a free valid slot and persists it', async () => {
    const { book, repository } = setup();

    const result = await book.execute({
      customerPhone: '573001112233',
      customerName: 'Ana',
      start: local('2026-12-01T08:30'),
    });

    expect(result).toEqual({
      ok: true,
      appointment: {
        id: 'apt-1',
        customerPhone: '573001112233',
        customerName: 'Ana',
        start: local('2026-12-01T08:30'),
        createdAt: now,
      },
    });
    expect(await repository.findAll()).toHaveLength(1);
  });

  it('refuses a taken slot and offers the next free ones', async () => {
    const { book, repository } = setup();
    await book.execute({ customerPhone: '1', customerName: 'Ana', start: local('2026-12-01T08:00') });

    const result = await book.execute({
      customerPhone: '2',
      customerName: 'Luis',
      start: local('2026-12-01T08:00'),
    });

    expect(result).toEqual({
      ok: false,
      reason: 'slot_taken',
      alternatives: [local('2026-12-01T08:30'), local('2026-12-01T09:00'), local('2026-12-01T09:30')],
    });
    expect(await repository.findAll()).toHaveLength(1);
  });

  it('refuses a slot rejected by the schedule policy and offers alternatives', async () => {
    const { book } = setup();

    const result = await book.execute({
      customerPhone: '1',
      customerName: 'Ana',
      start: local('2026-12-01T10:00'),
    });

    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ reason: 'outside_business_hours' });
    // Next Tuesday, since 10:00 is closing time.
    expect(!result.ok && result.alternatives[0]).toEqual(local('2026-12-08T08:00'));
  });

  it('rejects an empty customer name', async () => {
    const { book } = setup();

    const result = await book.execute({ customerPhone: '1', customerName: '  ', start: local('2026-12-01T08:00') });

    expect(result).toEqual({ ok: false, reason: 'missing_customer_name', alternatives: [] });
  });
});
