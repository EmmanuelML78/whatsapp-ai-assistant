import type { Appointment } from '../domain/appointment.js';
import type { SchedulePolicy, SlotRejection } from '../domain/schedule-policy.js';
import type { AppointmentRepository } from './ports/appointment-repository.port.js';
import type { Runtime } from '../../shared/application/runtime.port.js';

export interface BookAppointmentInput {
  customerPhone: string;
  customerName: string;
  start: Date;
}

export type BookingRejection = SlotRejection | 'slot_taken' | 'missing_customer_name';

export type BookAppointmentResult =
  | { ok: true; appointment: Appointment }
  | { ok: false; reason: BookingRejection; alternatives: Date[] };

const ALTERNATIVES = 3;
const DAY_MS = 24 * 60 * 60_000;
const LOOKAHEAD_MS = 31 * DAY_MS;

export class BookAppointment {
  constructor(
    private readonly appointments: AppointmentRepository,
    private readonly policy: SchedulePolicy,
    private readonly runtime: Runtime,
  ) {}

  async execute(input: BookAppointmentInput): Promise<BookAppointmentResult> {
    const customerName = input.customerName.trim();
    if (!customerName) return { ok: false, reason: 'missing_customer_name', alternatives: [] };

    const now = this.runtime.now();
    const check = this.policy.check(input.start, now);
    if (!check.ok) return { ok: false, reason: check.reason, alternatives: await this.alternatives(input.start, now) };

    const appointment: Appointment = {
      id: this.runtime.nextId(),
      customerPhone: input.customerPhone,
      customerName,
      start: input.start,
      createdAt: now,
    };
    const saved = await this.appointments.saveIfSlotFree(appointment);
    if (!saved) return { ok: false, reason: 'slot_taken', alternatives: await this.alternatives(input.start, now) };

    return { ok: true, appointment };
  }

  private async alternatives(requested: Date, now: Date): Promise<Date[]> {
    const from = requested.getTime() > now.getTime() ? requested : now;
    const taken = new Set(
      (await this.appointments.findStartsBetween(from, new Date(from.getTime() + LOOKAHEAD_MS))).map((d) => d.getTime()),
    );
    return this.policy.nextSlots(from, ALTERNATIVES, now, (slot) => !taken.has(slot.getTime()));
  }
}
