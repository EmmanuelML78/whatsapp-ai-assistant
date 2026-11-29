/** Opening hours for one weekday, in clinic local time ("HH:mm"). */
export interface DayHours {
  open: string;
  close: string;
}

export interface ScheduleConfig {
  /** Clinic offset from UTC in minutes (Colombia: -300). The clinic is assumed to have no DST. */
  utcOffsetMinutes: number;
  slotMinutes: number;
  /** Keyed by weekday, 0 = Sunday ... 6 = Saturday. Missing days are closed. */
  weeklyHours: Partial<Record<number, DayHours>>;
}

export type SlotRejection = 'misaligned_slot' | 'outside_business_hours' | 'in_the_past';
export type SlotCheck = { ok: true } | { ok: false; reason: SlotRejection };

const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;
/** How far ahead `nextSlots` searches before giving up. */
const SEARCH_HORIZON_DAYS = 31;

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Pure scheduling rules for a clinic: when a slot can be booked, and which slots come next. */
export class SchedulePolicy {
  constructor(private readonly config: ScheduleConfig) {}

  get slotMinutes(): number {
    return this.config.slotMinutes;
  }

  check(start: Date, now: Date): SlotCheck {
    if (start.getTime() <= now.getTime()) return { ok: false, reason: 'in_the_past' };

    const { weekday, minuteOfDay } = this.toLocal(start);
    if (start.getUTCSeconds() !== 0 || start.getUTCMilliseconds() !== 0 || minuteOfDay % this.config.slotMinutes !== 0) {
      return { ok: false, reason: 'misaligned_slot' };
    }

    const hours = this.config.weeklyHours[weekday];
    if (!hours) return { ok: false, reason: 'outside_business_hours' };
    const opensAt = toMinutes(hours.open);
    const closesAt = toMinutes(hours.close);
    if (minuteOfDay < opensAt || minuteOfDay + this.config.slotMinutes > closesAt) {
      return { ok: false, reason: 'outside_business_hours' };
    }
    return { ok: true };
  }

  /**
   * Valid slots strictly after `after`, in order, for which `isFree` returns true.
   * Stops at `count` results or after the search horizon.
   */
  nextSlots(after: Date, count: number, now: Date, isFree: (slot: Date) => boolean = () => true): Date[] {
    const stepMs = this.config.slotMinutes * MINUTE_MS;
    const results: Date[] = [];
    let candidate = this.alignUp(new Date(after.getTime() + 1));
    const limit = after.getTime() + SEARCH_HORIZON_DAYS * DAY_MINUTES * MINUTE_MS;

    while (results.length < count && candidate.getTime() <= limit) {
      if (this.check(candidate, now).ok && isFree(candidate)) results.push(candidate);
      candidate = new Date(candidate.getTime() + stepMs);
    }
    return results;
  }

  /** Rounds up to the next slot boundary in clinic local time. */
  private alignUp(date: Date): Date {
    const stepMs = this.config.slotMinutes * MINUTE_MS;
    const offsetMs = this.config.utcOffsetMinutes * MINUTE_MS;
    const localMs = date.getTime() + offsetMs;
    return new Date(Math.ceil(localMs / stepMs) * stepMs - offsetMs);
  }

  private toLocal(date: Date): { weekday: number; minuteOfDay: number } {
    const local = new Date(date.getTime() + this.config.utcOffsetMinutes * MINUTE_MS);
    return { weekday: local.getUTCDay(), minuteOfDay: local.getUTCHours() * 60 + local.getUTCMinutes() };
  }
}
