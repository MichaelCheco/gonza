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

export const gymTime = (value: dayjs.ConfigType, timezoneName: string) => {
  const offsetMinutes = getTimeZoneOffsetMinutes(value, timezoneName);
  return dayjs(value).utcOffset(offsetMinutes);
};

export const gymDate = (date: string, timezoneName: string) => {
  const localMidnightAsUtc = dayjs.utc(`${date}T00:00:00.000Z`);
  let offsetMinutes = getTimeZoneOffsetMinutes(localMidnightAsUtc, timezoneName);
  let instant = localMidnightAsUtc.subtract(offsetMinutes, 'minute');
  const resolvedOffsetMinutes = getTimeZoneOffsetMinutes(instant, timezoneName);

  if (resolvedOffsetMinutes !== offsetMinutes) {
    offsetMinutes = resolvedOffsetMinutes;
    instant = localMidnightAsUtc.subtract(offsetMinutes, 'minute');
  }

  return dayjs.utc(instant).utcOffset(offsetMinutes);
};

export const getGymDateRangeIso = (
  startDate: string,
  endDateExclusive: string,
  timezoneName: string
) => ({
  startAt: gymDate(startDate, timezoneName).toISOString(),
  endAt: gymDate(endDateExclusive, timezoneName).toISOString(),
});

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
