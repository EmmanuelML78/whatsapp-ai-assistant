import { and, asc, eq, gte, lte } from 'drizzle-orm';
import type { AppointmentRepository } from '../../application/ports/appointment-repository.port.js';
import type { Appointment } from '../../domain/appointment.js';
import type { Database } from '../../../database/database.js';
import { appointments } from './appointments.table.js';

export class PostgresAppointmentRepository implements AppointmentRepository {
  constructor(private readonly db: Database) {}

  /** One INSERT guarded by the unique start: atomic without a lookup that two requests could both pass. */
  async saveIfSlotFree(appointment: Appointment): Promise<boolean> {
    const inserted = await this.db
      .insert(appointments)
      .values(appointment)
      .onConflictDoNothing({ target: appointments.start })
      .returning({ id: appointments.id });
    return inserted.length === 1;
  }

  async isSlotTaken(start: Date): Promise<boolean> {
    const rows = await this.db.select({ id: appointments.id }).from(appointments).where(eq(appointments.start, start)).limit(1);
    return rows.length > 0;
  }

  async findStartsBetween(from: Date, to: Date): Promise<Date[]> {
    const rows = await this.db
      .select({ start: appointments.start })
      .from(appointments)
      .where(and(gte(appointments.start, from), lte(appointments.start, to)))
      .orderBy(asc(appointments.start));
    return rows.map((r) => r.start);
  }

  async findAll(): Promise<Appointment[]> {
    return this.db.select().from(appointments).orderBy(asc(appointments.start));
  }
}
