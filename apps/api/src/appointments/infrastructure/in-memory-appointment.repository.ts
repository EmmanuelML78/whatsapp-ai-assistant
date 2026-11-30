import type { Appointment } from '../domain/appointment.js';
import type { AppointmentRepository } from '../application/ports/appointment-repository.port.js';

/** Development/test adapter. The check-and-insert runs synchronously, so it is atomic within one process. */
export class InMemoryAppointmentRepository implements AppointmentRepository {
  private readonly byStart = new Map<number, Appointment>();

  async saveIfSlotFree(appointment: Appointment): Promise<boolean> {
    const key = appointment.start.getTime();
    if (this.byStart.has(key)) return false;
    // Same rule as the primary key in Postgres: an id is never reused, and that is an error, not a taken slot.
    if ([...this.byStart.values()].some((a) => a.id === appointment.id)) {
      throw new Error(`Appointment ${appointment.id} already exists`);
    }
    this.byStart.set(key, { ...appointment });
    return true;
  }

  async isSlotTaken(start: Date): Promise<boolean> {
    return this.byStart.has(start.getTime());
  }

  async findStartsBetween(from: Date, to: Date): Promise<Date[]> {
    return [...this.byStart.values()]
      .map((a) => a.start)
      .filter((s) => s.getTime() >= from.getTime() && s.getTime() <= to.getTime());
  }

  async findAll(): Promise<Appointment[]> {
    return [...this.byStart.values()]
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((a) => ({ ...a }));
  }
}
