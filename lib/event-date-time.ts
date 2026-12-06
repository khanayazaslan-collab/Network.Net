const LOCAL_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const MAX_EVENT_SCHEDULE_MS = 366 * 24 * 60 * 60 * 1000;

export function getCalendarDays(month: Date): Array<Date | null> {
  if (!Number.isFinite(month.getTime())) return Array(42).fill(null);

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDayOffset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  return Array.from({ length: 42 }, (_, index) => {
    const day = index - firstDayOffset + 1;
    return day > 0 && day <= daysInMonth
      ? new Date(year, monthIndex, day)
      : null;
  });
}

export function isSameLocalDay(first: Date, second: Date): boolean {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

export function isPastCalendarDay(day: Date, today = new Date()): boolean {
  const startOfDay = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  return startOfDay < startOfToday;
}

export function isEventDateWithinScheduleWindow(
  day: Date,
  now = new Date(),
): boolean {
  if (!Number.isFinite(day.getTime()) || !Number.isFinite(now.getTime())) {
    return false;
  }

  const startOfDay = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const latestDate = new Date(now.getTime() + MAX_EVENT_SCHEDULE_MS);
  const lastSelectableDay = new Date(
    latestDate.getFullYear(),
    latestDate.getMonth(),
    latestDate.getDate(),
  );

  return startOfDay >= startOfToday && startOfDay <= lastSelectableDay;
}

export function combineLocalDateAndTime(
  date: Date | null,
  time: string | null,
): Date | null {
  if (
    !date ||
    !Number.isFinite(date.getTime()) ||
    !time ||
    !LOCAL_TIME_PATTERN.test(time)
  ) {
    return null;
  }

  const [hour, minute] = time.split(":").map(Number);
  const result = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hour,
    minute,
  );

  if (
    result.getFullYear() !== date.getFullYear() ||
    result.getMonth() !== date.getMonth() ||
    result.getDate() !== date.getDate() ||
    result.getHours() !== hour ||
    result.getMinutes() !== minute
  ) {
    return null;
  }

  return result;
}

export function isValidEventTime(
  date: Date | null,
  time: string | null,
  now = new Date(),
): boolean {
  const localDateTime = combineLocalDateAndTime(date, time);
  return (
    localDateTime !== null &&
    localDateTime.getTime() > now.getTime() &&
    localDateTime.getTime() <= now.getTime() + MAX_EVENT_SCHEDULE_MS
  );
}
