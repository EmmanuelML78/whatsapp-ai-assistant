import { SchedulePolicy } from './schedule-policy.js';

// Clinic in Colombia (UTC-5). Monday-Friday 08:00-12:00, Saturday 08:00-10:00.
const policy = new SchedulePolicy({
  utcOffsetMinutes: -300,
  slotMinutes: 30,
  weeklyHours: {
    1: { open: '08:00', close: '12:00' },
    2: { open: '08:00', close: '12:00' },
    3: { open: '08:00', close: '12:00' },
    4: { open: '08:00', close: '12:00' },
    5: { open: '08:00', close: '12:00' },
    6: { open: '08:00', close: '10:00' },
  },
});

// 2026-12-01 is a Tuesday. 09:00 local = 14:00 UTC.
const now = new Date('2026-11-30T13:00:00Z');
const local = (isoLocal: string) => new Date(`${isoLocal}:00-05:00`);

describe('SchedulePolicy', () => {
  it('accepts an aligned future slot inside business hours', () => {
    expect(policy.check(local('2026-12-01T09:00'), now)).toEqual({ ok: true });
  });

  it('rejects a slot that is not aligned to the slot length', () => {
    expect(policy.check(local('2026-12-01T09:15'), now)).toEqual({
      ok: false,
      reason: 'misaligned_slot',
    });
  });

  it('rejects a slot outside business hours, including one that would end after closing', () => {
    expect(policy.check(local('2026-12-01T07:30'), now)).toEqual({
      ok: false,
      reason: 'outside_business_hours',
    });
    expect(policy.check(local('2026-12-01T12:00'), now)).toEqual({
      ok: false,
      reason: 'outside_business_hours',
    });
    // Sunday is closed.
    expect(policy.check(local('2026-12-06T09:00'), now)).toEqual({
      ok: false,
      reason: 'outside_business_hours',
    });
  });

  it('accepts the last slot that ends exactly at closing time', () => {
    expect(policy.check(local('2026-12-01T11:30'), now)).toEqual({ ok: true });
  });

  it('rejects slots in the past', () => {
    expect(policy.check(local('2026-11-30T08:00'), now)).toEqual({
      ok: false,
      reason: 'in_the_past',
    });
  });

  it('lists the next valid slots after a given time, skipping closed days', () => {
    const slots = policy.nextSlots(local('2026-12-05T09:30'), 3, now);
    expect(slots.map((s) => s.toISOString())).toEqual([
      local('2026-12-07T08:00').toISOString(), // Saturday closes at 10:00; Sunday closed
      local('2026-12-07T08:30').toISOString(),
      local('2026-12-07T09:00').toISOString(),
    ]);
  });
});
