/** Formats a UTC offset in minutes as an ISO 8601 suffix, e.g. -300 -> "-05:00". */
export function offsetSuffix(utcOffsetMinutes: number): string {
  const sign = utcOffsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(utcOffsetMinutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

const LOCAL_DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}):(\d{2})$/;

/** Parses a clinic-local "YYYY-MM-DD HH:MM" (or "T" separated) into an absolute instant. Returns undefined when invalid. */
export function parseClinicLocalDateTime(value: string, utcOffsetMinutes: number): Date | undefined {
  const match = LOCAL_DATE_TIME.exec(value.trim());
  if (!match) return undefined;
  const [, date, hours, minutes] = match;
  const parsed = new Date(`${date}T${hours.padStart(2, '0')}:${minutes}:00${offsetSuffix(utcOffsetMinutes)}`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

/** Formats an instant as clinic-local "YYYY-MM-DD HH:MM (weekday)" for prompts. */
export function formatClinicLocalDateTime(instant: Date, utcOffsetMinutes: number): string {
  const local = new Date(instant.getTime() + utcOffsetMinutes * 60_000);
  const iso = local.toISOString();
  const weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][local.getUTCDay()];
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} (${weekday})`;
}
