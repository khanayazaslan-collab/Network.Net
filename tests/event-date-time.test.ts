import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  combineLocalDateAndTime,
  getCalendarDays,
  isEventDateWithinScheduleWindow,
  isValidEventTime,
  isPastCalendarDay,
  MAX_EVENT_SCHEDULE_MS,
} from "../lib/event-date-time";

describe("event date and time helpers", () => {
  it("builds a Monday-first six-week calendar including leap days", () => {
    const days = getCalendarDays(new Date(2024, 1, 1));

    expect(days).toHaveLength(42);
    expect(days.slice(0, 3)).toEqual([null, null, null]);
    expect(days[3]).toEqual(new Date(2024, 1, 1));
    expect(days[31]).toEqual(new Date(2024, 1, 29));
    expect(days[32]).toBeNull();
  });

  it("combines a selected local date and time without changing either", () => {
    const combined = combineLocalDateAndTime(new Date(2026, 11, 10), "17:45");

    expect(combined).not.toBeNull();
    expect([
      combined?.getFullYear(),
      combined?.getMonth(),
      combined?.getDate(),
      combined?.getHours(),
      combined?.getMinutes(),
    ]).toEqual([2026, 11, 10, 17, 45]);
    expect(combineLocalDateAndTime(new Date(2026, 11, 10), "24:00")).toBeNull();
    expect(combineLocalDateAndTime(null, "17:45")).toBeNull();
  });

  it("creates an API-compatible timestamp for the reported Dec 10 selection", () => {
    const now = new Date(2026, 11, 6, 9, 11);
    const date = new Date(2026, 11, 10);
    const startsAt = combineLocalDateAndTime(date, "17:00");

    expect(isValidEventTime(date, "17:00", now)).toBe(true);
    expect(startsAt).not.toBeNull();
    expect(z.string().datetime().safeParse(startsAt?.toISOString()).success).toBe(
      true,
    );
  });

  it("rejects past dates and times outside the API scheduling window", () => {
    const now = new Date(2026, 11, 10, 17, 45);
    const beyondWindow = new Date(
      now.getTime() + MAX_EVENT_SCHEDULE_MS + 60_000,
    );
    const beyondWindowTime = `${String(beyondWindow.getHours()).padStart(2, "0")}:${String(beyondWindow.getMinutes()).padStart(2, "0")}`;

    expect(isPastCalendarDay(new Date(2026, 11, 9), now)).toBe(true);
    expect(isPastCalendarDay(new Date(2026, 11, 10), now)).toBe(false);
    expect(isEventDateWithinScheduleWindow(new Date(2026, 11, 9), now)).toBe(
      false,
    );
    expect(isEventDateWithinScheduleWindow(beyondWindow, now)).toBe(true);
    expect(
      isEventDateWithinScheduleWindow(
        new Date(beyondWindow.getTime() + 86_400_000),
        now,
      ),
    ).toBe(false);
    expect(isValidEventTime(new Date(2026, 11, 10), "17:45", now)).toBe(false);
    expect(isValidEventTime(new Date(2026, 11, 10), "18:00", now)).toBe(true);
    expect(isValidEventTime(beyondWindow, beyondWindowTime, now)).toBe(false);
  });
});
