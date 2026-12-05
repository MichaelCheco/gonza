import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

export const DEFAULT_GYM_TIMEZONE = 'America/Los_Angeles';

const timeZoneFormatters = new Map<string, Intl.DateTimeFormat>();

const getTimeZoneFormatter = (timezoneName: string) => {
  const cached = timeZoneFormatters.get(timezoneName);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezoneName,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  timeZoneFormatters.set(timezoneName, formatter);
  return formatter;
};

const getTimeZoneOffsetMinutes = (value: dayjs.ConfigType, timezoneName: string) => {
  const timestamp = dayjs(value).valueOf();
  const values: Record<string, number> = {};

  for (const part of getTimeZoneFormatter(timezoneName).formatToParts(new Date(timestamp))) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }

  const zonedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour === 24 ? 0 : values.hour,
    values.minute,
    values.second
  );
  const wholeSecondTimestamp = timestamp - ((timestamp % 1000) + 1000) % 1000;
  return (zonedAsUtc - wholeSecondTimestamp) / 60_000;
};

const parseWallClockTime = (time: string): { hour: number; minute: number; second: number } | null => {
  const trimmed = time.trim();
  const amPmMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(trimmed);
  if (amPmMatch) {
    const rawHour = Number(amPmMatch[1]);
    const minute = Number(amPmMatch[2]);
    const second = amPmMatch[3] ? Number(amPmMatch[3]) : 0;
    const period = amPmMatch[4].toUpperCase();
    if (rawHour < 1 || rawHour > 12 || minute > 59 || second > 59) return null;
    const hour = (rawHour % 12) + (period === 'PM' ? 12 : 0);
    return { hour, minute, second };
  }

  const twentyFourMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/.exec(trimmed);
  if (twentyFourMatch) {
    const hour = Number(twentyFourMatch[1]);
    const minute = Number(twentyFourMatch[2]);
    const second = twentyFourMatch[3] ? Number(twentyFourMatch[3]) : 0;
    if (hour > 23 || minute > 59 || second > 59) return null;
    return { hour, minute, second };
  }

  return null;
};

export const gymTime = (value: dayjs.ConfigType, timezoneName: string) => {
  const offsetMinutes = getTimeZoneOffsetMinutes(value, timezoneName);
  return dayjs(value).utcOffset(offsetMinutes);
};

export const gymTodayDate = (
  timezoneName: string,
  now: dayjs.ConfigType = new Date()
) => gymTime(now, timezoneName).format('YYYY-MM-DD');

export const addGymDays = (date: string, days: number) => (
  dayjs.utc(`${date}T00:00:00.000Z`).add(days, 'day').format('YYYY-MM-DD')
);

export const gymDateTime = (
  date: string,
  time: string,
  timezoneName: string
) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return dayjs.utc(Number.NaN);
  const parsedTime = parseWallClockTime(time);
  if (!parsedTime) return dayjs.utc(Number.NaN);

  const hh = String(parsedTime.hour).padStart(2, '0');
  const mm = String(parsedTime.minute).padStart(2, '0');
  const ss = String(parsedTime.second).padStart(2, '0');
  const localAsUtc = dayjs.utc(`${date}T${hh}:${mm}:${ss}.000Z`);

  let offsetMinutes = getTimeZoneOffsetMinutes(localAsUtc, timezoneName);
  let instant = localAsUtc.subtract(offsetMinutes, 'minute');
  const resolvedOffsetMinutes = getTimeZoneOffsetMinutes(instant, timezoneName);

  if (resolvedOffsetMinutes !== offsetMinutes) {
    offsetMinutes = resolvedOffsetMinutes;
    instant = localAsUtc.subtract(offsetMinutes, 'minute');
  }

  return dayjs.utc(instant).utcOffset(offsetMinutes);
};

export const gymDate = (date: string, timezoneName: string) => (
  gymDateTime(date, '00:00:00', timezoneName)
);

export const getGymDateRangeIso = (
  startDate: string,
  endDateExclusive: string,
  timezoneName: string
) => ({
  startAt: gymDate(startDate, timezoneName).toISOString(),
  endAt: gymDate(endDateExclusive, timezoneName).toISOString(),
});

/**
 * DateTimePicker displays and edits JS Dates in the device's local timezone.
 * These helpers map between gym wall-clock hours/minutes and a local picker Date
 * so editing a session time never shifts when the coach's device is in another timezone.
 */
export const wallClockToPickerDate = (hour: number, minute: number) => (
  new Date(2000, 0, 1, hour, minute, 0, 0)
);

export const formatPickerWallClock = (
  pickerDate: Date,
  format: 'HH:mm:ss' | 'h:mm A'
) => {
  const hour = pickerDate.getHours();
  const minute = pickerDate.getMinutes();

  if (format === 'HH:mm:ss') {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
  }

  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`;
};

export const getDurationLabel = (startsAt: string, endsAt: string) => {
  const minutes = Math.max(dayjs(endsAt).diff(dayjs(startsAt), 'minute'), 0);
  if (minutes < 60) return `${minutes} min`;
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} ${hours === 1 ? 'hr' : 'hrs'}`;
  }
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
};

export const getTimeZoneDisplayName = (timezoneName: string) => {
  const parts = new Intl.DateTimeFormat(undefined, {
    timeZone: timezoneName,
    timeZoneName: 'short',
  }).formatToParts(new Date());

  return parts.find((part) => part.type === 'timeZoneName')?.value ?? timezoneName;
};

export { dayjs };
