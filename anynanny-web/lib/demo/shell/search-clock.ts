import { DEMO_SHIFT_END_MS, DEMO_SHIFT_START_MS } from "../simulation/fixtures";
import type { DemoSearchInput } from "../simulation/types";

/** Display and form fields use Israel civil time. The engine stores UTC instants. */
export const DEMO_DISPLAY_TIME_ZONE = "Asia/Jerusalem";

export type DemoIsraelSearchFields = {
  city: string;
  date: string;
  endDate: string;
  startHour: string;
  startMinute: string;
  endHour: string;
  endMinute: string;
  minRating: string;
  maxHourlyRate: string;
  minExperience: string;
  verifiedOnly: boolean;
  favoritesOnly: boolean;
};

export type IsraelWallParts = {
  date: string;
  hour: string;
  minute: string;
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function wallParts(ms: number, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number } {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).formatToParts(new Date(ms));
  const bag = new Map(formatted.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  const hourText = bag.get("hour") === "24" ? "0" : (bag.get("hour") ?? "0");
  return {
    year: Number(bag.get("year")),
    month: Number(bag.get("month")),
    day: Number(bag.get("day")),
    hour: Number(hourText),
    minute: Number(bag.get("minute"))
  };
}

function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const wall = wallParts(utcMs, timeZone);
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, 0);
  return asUtc - utcMs;
}

export function israelWallFromMs(ms: number): IsraelWallParts {
  const wall = wallParts(ms, DEMO_DISPLAY_TIME_ZONE);
  return {
    date: `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`,
    hour: pad(wall.hour),
    minute: pad(wall.minute)
  };
}

/** Interpret a form date and clock as Asia/Jerusalem and return the UTC instant. */
export function israelLocalToUtcMs(date: string, hour: string, minute: string): number | null {
  const day = date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  if (!/^\d{1,2}$/.test(hour.trim()) || !/^\d{1,2}$/.test(minute.trim())) return null;
  const hh = Number(hour);
  const mm = Number(minute);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  const localAsUtc = Date.UTC(year, month - 1, dayOfMonth, hh, mm, 0);
  let utc = localAsUtc - zoneOffsetMs(localAsUtc, DEMO_DISPLAY_TIME_ZONE);
  utc = localAsUtc - zoneOffsetMs(utc, DEMO_DISPLAY_TIME_ZONE);
  return utc;
}

function utcFields(ms: number): IsraelWallParts {
  const date = new Date(ms);
  return {
    date: date.toISOString().slice(0, 10),
    hour: pad(date.getUTCHours()),
    minute: pad(date.getUTCMinutes())
  };
}

function optionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? numeric : null;
}

function optionalRating(value: string): number | null {
  if (!value.trim() || value === "all") return null;
  return optionalNumber(value);
}

export function defaultIsraelSearchFields(): DemoIsraelSearchFields {
  const start = israelWallFromMs(DEMO_SHIFT_START_MS);
  const end = israelWallFromMs(DEMO_SHIFT_END_MS);
  return {
    city: "תל אביב-יפו",
    date: start.date,
    endDate: end.date,
    startHour: start.hour,
    startMinute: start.minute,
    endHour: end.hour,
    endMinute: end.minute,
    minRating: "all",
    maxHourlyRate: "",
    minExperience: "0",
    verifiedOnly: false,
    favoritesOnly: false
  };
}

/** Convert Israel form fields into the engine's UTC search contract. */
export function demoSearchInputFromIsrael(fields: DemoIsraelSearchFields): DemoSearchInput | null {
  const startMs = israelLocalToUtcMs(fields.date, fields.startHour, fields.startMinute);
  const endMs = israelLocalToUtcMs(fields.endDate, fields.endHour, fields.endMinute);
  if (startMs == null || endMs == null) return null;
  const start = utcFields(startMs);
  const end = utcFields(endMs);
  return {
    selectedCity: fields.city,
    searchDate: start.date,
    searchEndDate: end.date,
    searchStartHour: start.hour,
    searchStartMinute: start.minute,
    searchEndHour: end.hour,
    searchEndMinute: end.minute,
    minRating: optionalRating(fields.minRating),
    maxHourlyRateNis: optionalNumber(fields.maxHourlyRate),
    minExperienceYears: optionalNumber(fields.minExperience),
    verifiedOnly: fields.verifiedOnly,
    favoritesOnly: fields.favoritesOnly
  };
}

export function simulationClockCaption(ms: number): string {
  const when = new Intl.DateTimeFormat("he-IL", {
    timeZone: DEMO_DISPLAY_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date(ms));
  return `שעון הסימולציה: ${when} (שעון ישראל). זה אינו התאריך האמיתי.`;
}

/** Quiet clock line for the shift screen. The long caption stays available for tests. */
export function simulationClockShort(ms: number): string {
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: DEMO_DISPLAY_TIME_ZONE,
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date(ms));
}
