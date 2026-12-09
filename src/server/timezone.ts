export interface ComputedReminderSlot {
  reminderType: '24h' | 'event_day' | '1h';
  scheduledForUtc: string;
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function parseTime12hOr24h(timeStr: string): { hours: number; minutes: number } | null {
  const cleaned = timeStr.trim();
  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(cleaned);
  if (match12) {
    let hours = Number(match12[1]);
    const minutes = Number(match12[2]);
    const meridiem = match12[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    if (meridiem === 'PM' && hours !== 12) hours += 12;
    return { hours, minutes };
  }

  const match24 = /^(\d{1,2}):(\d{2})$/.exec(cleaned);
  if (match24) {
    const hours = Number(match24[1]);
    const minutes = Number(match24[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return { hours, minutes };
  }

  return null;
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date(utcMs));
  const lookup: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      lookup[part.type] = Number(part.value);
    }
  }
  const hour = lookup.hour === 24 ? 0 : lookup.hour;
  const asUtc = Date.UTC(
    lookup.year,
    lookup.month - 1,
    lookup.day,
    hour,
    lookup.minute,
    lookup.second
  );
  return asUtc - utcMs;
}

/**
 * Converts a local wall-clock date + time in an IANA timezone to an exact UTC Date.
 * Uses two-pass offset convergence to handle Daylight Saving Time boundaries accurately.
 */
export function zonedWallClockToUtcDate(
  dateStr: string,
  hours: number,
  minutes: number,
  timeZone: string
): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid date format: ${dateStr}`);
  }
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const approxUtc = Date.UTC(y, m - 1, d, hours, minutes, 0, 0);
  const offset1 = getTimeZoneOffsetMs(approxUtc, tz);
  const pass1 = approxUtc - offset1;
  const offset2 = getTimeZoneOffsetMs(pass1, tz);
  return new Date(approxUtc - offset2);
}

export function eventStartUtc(dateStr: string, startTime: string, timeZone: string): Date {
  const parsed = parseTime12hOr24h(startTime) ?? { hours: 9, minutes: 0 };
  return zonedWallClockToUtcDate(dateStr, parsed.hours, parsed.minutes, timeZone);
}

export function computeReminderSchedule(
  dateStr: string,
  startTime: string,
  timeZone: string,
  includeOneHour: boolean
): ComputedReminderSlot[] {
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const startUtc = eventStartUtc(dateStr, startTime, tz);
  const startMs = startUtc.getTime();

  const slots: ComputedReminderSlot[] = [
    {
      reminderType: '24h',
      scheduledForUtc: new Date(startMs - 24 * 60 * 60 * 1000).toISOString(),
    },
  ];

  // Event-day reminder at 08:00 AM local time, or 2h before start if event begins before 08:00 AM
  const morningUtc = zonedWallClockToUtcDate(dateStr, 8, 0, tz);
  const eventDayMs =
    morningUtc.getTime() < startMs
      ? morningUtc.getTime()
      : startMs - 2 * 60 * 60 * 1000;

  slots.push({
    reminderType: 'event_day',
    scheduledForUtc: new Date(eventDayMs).toISOString(),
  });

  if (includeOneHour) {
    slots.push({
      reminderType: '1h',
      scheduledForUtc: new Date(startMs - 60 * 60 * 1000).toISOString(),
    });
  }

  return slots;
}
