import { beforeEach, describe, expect, it } from 'vitest';
import type { AppointmentRepository } from '../application/ports/appointment-repository.port.js';
import type { Appointment } from '../domain/appointment.js';

const appointment = (id: string, start: string): Appointment => ({
  id,
  customerPhone: '573001112233',
  customerName: 'Ana Gómez',
  start: new Date(start),
  createdAt: new Date('2026-11-30T13:00:00Z'),
});

/** Behaviour every AppointmentRepository adapter must have. */
export function appointmentRepositoryContract(name: string, create: () => Promise<AppointmentRepository>) {
  describe(`${name} (AppointmentRepository contract)`, () => {
    let repo: AppointmentRepository;
    beforeEach(async () => {
      repo = await create();
    });

    it('saves an appointment once per slot', async () => {
      await expect(repo.saveIfSlotFree(appointment('a1', '2026-12-01T14:30:00Z'))).resolves.toBe(true);
      await expect(repo.saveIfSlotFree(appointment('a2', '2026-12-01T14:30:00Z'))).resolves.toBe(false);
      await expect(repo.findAll()).resolves.toEqual([appointment('a1', '2026-12-01T14:30:00Z')]);
    });

    it('does not report a reused id as a taken slot', async () => {
      await repo.saveIfSlotFree(appointment('dup', '2026-12-01T17:00:00Z'));
      await expect(repo.saveIfSlotFree(appointment('dup', '2026-12-01T17:30:00Z'))).rejects.toThrow();
    });

    it('lets only one of several concurrent bookings take a slot', async () => {
      const results = await Promise.all(
        ['c1', 'c2', 'c3', 'c4', 'c5'].map((id) => repo.saveIfSlotFree(appointment(id, '2026-12-01T15:00:00Z'))),
      );
      expect(results.filter(Boolean)).toHaveLength(1);
      await expect(repo.findAll()).resolves.toHaveLength(1);
    });

    it('reports taken slots and lists starts in an inclusive range, sorted', async () => {
      await repo.saveIfSlotFree(appointment('b2', '2026-12-01T16:00:00Z'));
      await repo.saveIfSlotFree(appointment('b1', '2026-12-01T15:30:00Z'));
      await repo.saveIfSlotFree(appointment('b3', '2026-12-02T15:30:00Z'));

      await expect(repo.isSlotTaken(new Date('2026-12-01T16:00:00Z'))).resolves.toBe(true);
      await expect(repo.isSlotTaken(new Date('2026-12-01T16:30:00Z'))).resolves.toBe(false);
      const starts = await repo.findStartsBetween(new Date('2026-12-01T15:30:00Z'), new Date('2026-12-01T16:00:00Z'));
      expect(starts.map((d) => d.toISOString()).sort()).toEqual(['2026-12-01T15:30:00.000Z', '2026-12-01T16:00:00.000Z']);
      expect((await repo.findAll()).map((a) => a.id)).toEqual(['b1', 'b2', 'b3']);
    });
  });
}
