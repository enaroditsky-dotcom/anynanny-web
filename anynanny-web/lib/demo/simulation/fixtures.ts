import type { DemoParent, DemoSearchInput, DemoShift, DemoSitter } from "./types";

/**
 * Fixed virtual origin. Every simulation starts here, independent of the
 * machine clock. The shift is later the same UTC day so tests can seek to it.
 */
export const DEMO_CLOCK_ORIGIN_MS = Date.UTC(2026, 5, 15, 6, 0, 0);

export const DEMO_SHIFT_START_MS = Date.UTC(2026, 5, 15, 16, 0, 0);

export const DEMO_SHIFT_END_MS = Date.UTC(2026, 5, 15, 18, 0, 0);

export const DEMO_CANONICAL_SHIFT: DemoShift = {
  startMs: DEMO_SHIFT_START_MS,
  endMs: DEMO_SHIFT_END_MS
};

export const DEMO_PARENT_ID = "demo-parent-01";

export const DEMO_CONTROLLED_SITTER_ID = "demo-sitter-01";

export const DEMO_PARENT: DemoParent = {
  id: DEMO_PARENT_ID,
  firstName: "אדם",
  lastName: "דמואב",
  age: 38,
  city: "תל אביב - יפו",
  childrenCount: 2,
  childrenAges: "4, 7",
  description: "הורה בדיוני לתרגול ההדגמה. אין קשר לאדם אמיתי.",
  publicId: "demo-public-parent-0000"
};

export const DEMO_SITTERS: readonly DemoSitter[] = [
  {
    id: "demo-sitter-01",
    firstName: "מאיה",
    lastName: "דמו-אור",
    age: 27,
    yearsExperience: 4,
    hourlyRateNis: 55,
    rating: 4.9,
    reviewCount: 18,
    description: "בייביסיטר בדיונית להדגמה. אוהבת משחקי קופסה וסיפור לפני השינה.",
    workingCity: "תל אביב - יפו"
  },
  {
    id: "demo-sitter-02",
    firstName: "יעל",
    lastName: "בדיקה",
    age: 31,
    yearsExperience: 8,
    hourlyRateNis: 60,
    rating: 4.8,
    reviewCount: 42,
    description: "דמות תרגול. מנוסה עם ילדים בגיל הגן וערב של שגרה רגועה.",
    workingCity: "חיפה"
  },
  {
    id: "demo-sitter-03",
    firstName: "שירה",
    lastName: "סימול",
    age: 24,
    yearsExperience: 2,
    hourlyRateNis: 48,
    rating: 4.7,
    reviewCount: 11,
    description: "פרופיל מומצא. מתאימה למשמרת קצרה אחרי הצהריים.",
    workingCity: "ירושלים"
  },
  {
    id: "demo-sitter-04",
    firstName: "תמר",
    lastName: "לדוגמה",
    age: 29,
    yearsExperience: 6,
    hourlyRateNis: 65,
    rating: 5,
    reviewCount: 27,
    description: "כרטיס הדגמה בלבד. מכינה ארוחת ערב קלה לפי מה שהמשפחה השאירה.",
    workingCity: "באר שבע"
  },
  {
    id: "demo-sitter-05",
    firstName: "רוני",
    lastName: "פיקה",
    age: 34,
    yearsExperience: 10,
    hourlyRateNis: 70,
    rating: 4.6,
    reviewCount: 53,
    description: "דמות סימולציה. עובדת ברוגע עם שני ילדים באותו ערב.",
    workingCity: "הרצליה"
  },
  {
    id: "demo-sitter-06",
    firstName: "הילה",
    lastName: "תרגיל",
    age: 22,
    yearsExperience: 1,
    hourlyRateNis: 45,
    rating: 4.5,
    reviewCount: 6,
    description: "בייביסיטר מומצאת. חדשה יחסית וזמינה למשמרות ערב.",
    workingCity: "נתניה"
  },
  {
    id: "demo-sitter-07",
    firstName: "ליאורה",
    lastName: "הצגה",
    age: 36,
    yearsExperience: 12,
    hourlyRateNis: 75,
    rating: 4.9,
    reviewCount: 64,
    description: "פרופיל בדיוני. מקפידה על שגרת שינה ומעדכנת את ההורה בצ'אט ההדגמה.",
    workingCity: "רמת גן"
  },
  {
    id: "demo-sitter-08",
    firstName: "דנה",
    lastName: "אלמונית",
    age: 26,
    yearsExperience: 3,
    hourlyRateNis: 52,
    rating: 4.4,
    reviewCount: 9,
    description: "דמות לדוגמה. משחקי חצר כשמזג האוויר נוח.",
    workingCity: "חולון"
  },
  {
    id: "demo-sitter-09",
    firstName: "אביגיל",
    lastName: "דמואית",
    age: 33,
    yearsExperience: 9,
    hourlyRateNis: 68,
    rating: 4.8,
    reviewCount: 31,
    description: "כרטיס סימולציה. מלווה שיעורי בית קצרים ואז זמן שקט.",
    workingCity: "פתח תקווה"
  },
  {
    id: "demo-sitter-10",
    firstName: "מיכל",
    lastName: "פיקיטיב",
    age: 28,
    yearsExperience: 5,
    hourlyRateNis: 58,
    rating: 4.7,
    reviewCount: 22,
    description: "בייביסיטר בדיונית אחרונה ברשימת ההדגמה. תמיד אותה רשימה, בכל עיר.",
    workingCity: "ראשון לציון"
  }
];

export const DEMO_SITTER_IDS: readonly string[] = DEMO_SITTERS.map((sitter) => sitter.id);

const MISSING_CRITERIA_MESSAGE = "יש למלא עיר, תאריך ושעות כדי לחפש בייביסיטר פנויה.";
const MISSING_SHIFT_MESSAGE = "יש למלא תאריך ושעות כדי לחפש בייביסיטר פנויה.";
const PAST_SHIFT_MESSAGE = "לא ניתן לבקש משמרת בעבר";

export type DemoSearchValidation =
  | { ok: true; shift: DemoShift }
  | { ok: false; message: string };

function utcParts(ms: number): { date: string; hour: string; minute: string } {
  const date = new Date(ms);
  return {
    date: date.toISOString().slice(0, 10),
    hour: String(date.getUTCHours()).padStart(2, "0"),
    minute: String(date.getUTCMinutes()).padStart(2, "0")
  };
}

/** Search input for the canonical shift. City is required and does not filter results. */
export function canonicalSearchInput(
  city: string,
  extras: Partial<
    Pick<
      DemoSearchInput,
      "minRating" | "maxHourlyRateNis" | "minExperienceYears" | "verifiedOnly" | "favoritesOnly"
    >
  > = {}
): DemoSearchInput {
  const start = utcParts(DEMO_SHIFT_START_MS);
  const end = utcParts(DEMO_SHIFT_END_MS);
  return {
    selectedCity: city,
    searchDate: start.date,
    searchEndDate: end.date,
    searchStartHour: start.hour,
    searchStartMinute: start.minute,
    searchEndHour: end.hour,
    searchEndMinute: end.minute,
    ...extras
  };
}

function padClock(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  const numeric = Number(trimmed);
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 59) return null;
  return String(numeric).padStart(2, "0");
}

function parseUtcInstant(date: string, hour: string, minute: string): number | null {
  const day = date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const hh = padClock(hour);
  const mm = padClock(minute);
  if (!hh || !mm) return null;
  if (Number(hh) > 23) return null;
  const parsed = Date.parse(`${day}T${hh}:${mm}:00.000Z`);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Local copy of the required search gate.
 * `parent-search-validation` is not imported: it reaches `create-shift-request`,
 * which imports a database client type.
 */
export function validateDemoSearch(input: DemoSearchInput, nowMs: number): DemoSearchValidation {
  const city = input.selectedCity.trim();
  const startMs = parseUtcInstant(input.searchDate, input.searchStartHour, input.searchStartMinute);
  const endMs = parseUtcInstant(input.searchEndDate, input.searchEndHour, input.searchEndMinute);
  const clocksPresent = Boolean(
    input.searchDate.trim() &&
      input.searchEndDate.trim() &&
      input.searchStartHour.trim() &&
      input.searchStartMinute.trim() &&
      input.searchEndHour.trim() &&
      input.searchEndMinute.trim()
  );

  if (!city || !clocksPresent) {
    return { ok: false, message: !city ? MISSING_CRITERIA_MESSAGE : MISSING_SHIFT_MESSAGE };
  }
  if (startMs == null || endMs == null || endMs <= startMs) {
    return { ok: false, message: MISSING_SHIFT_MESSAGE };
  }
  if (startMs <= nowMs || endMs <= nowMs) {
    return { ok: false, message: PAST_SHIFT_MESSAGE };
  }
  return { ok: true, shift: { startMs, endMs } };
}

export function findDemoSitter(sitterId: string): DemoSitter | null {
  return DEMO_SITTERS.find((sitter) => sitter.id === sitterId) ?? null;
}
