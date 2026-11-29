import type { Appointment } from '../../domain/appointment.js';

export const APPOINTMENT_REPOSITORY = Symbol('APPOINTMENT_REPOSITORY');

export interface AppointmentRepository {
  /**
   * Persists the appointment only if no other appointment starts at the same time.
   * Must be atomic so two concurrent bookings cannot take the same slot.
   * Returns false when the slot was already taken.
   */
  saveIfSlotFree(appointment: Appointment): Promise<boolean>;
  isSlotTaken(start: Date): Promise<boolean>;
  findStartsBetween(from: Date, to: Date): Promise<Date[]>;
  findAll(): Promise<Appointment[]>;
}
