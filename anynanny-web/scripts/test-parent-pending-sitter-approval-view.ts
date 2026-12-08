import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CALENDAR_VIEW_OPTIONS,
  filterCalendarShiftsByView,
  isPendingSitterApprovalCalendarShift,
  isUpcomingOrActiveCalendarShift,
  isVisibleParentCalendarShift,
  PARENT_CALENDAR_LOAD_STATUSES,
  PARENT_CALENDAR_VIEW_OPTIONS,
  PARENT_PENDING_SITTER_APPROVAL_STATUS,
  sortCalendarShiftsChronologically
} from "../lib/bookings/calendar-shift-filters";
import { todayDateISO } from "../lib/bookings/booking-date-utils";
import { isSitterBookingAwaitingApprovalStatus } from "../lib/bookings/booking-realtime-handler";
import type { BookingStatusInput } from "../lib/bookings/booking-status-normalize";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function shift(overrides: {
  id?: string;
  status: "pending" | "approved" | "sitter_started" | "parent_started" | "rejected" | "completed" | "cancelled";
  bookingDate: string;
  startTime: string;
  endTime: string;
}) {
  return {
    id: overrides.id ?? overrides.status,
    bookingDate: overrides.bookingDate,
    startTime: overrides.startTime,
    endTime: overrides.endTime,
    status: overrides.status
  };
}

const now = Date.now();
const today = todayDateISO();
const futureDate = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 4);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
})();
const pending = shift({
  id: "pending-1",
  status: "pending",
  bookingDate: futureDate,
  startTime: `${futureDate}T18:00:00`,
  endTime: `${futureDate}T22:00:00`
});
const approved = shift({
  id: "approved-1",
  status: "approved",
  bookingDate: today,
  startTime: `${today}T18:00:00`,
  endTime: `${today}T22:00:00`
});
const requestedAlias = shift({
  id: "requested-1",
  status: "pending",
  bookingDate: futureDate,
  startTime: `${futureDate}T09:00:00`,
  endTime: `${futureDate}T12:00:00`
});

assert.equal(PARENT_PENDING_SITTER_APPROVAL_STATUS, "pending");
assert.equal(isSitterBookingAwaitingApprovalStatus("pending"), true);
assert.equal(isSitterBookingAwaitingApprovalStatus({ name: "requested" }), true);
assert.equal(isSitterBookingAwaitingApprovalStatus("approved"), false);
assert.equal(isPendingSitterApprovalCalendarShift("pending"), true);
assert.equal(isPendingSitterApprovalCalendarShift({ name: "requested" } satisfies BookingStatusInput), true);
assert.equal(isPendingSitterApprovalCalendarShift("approved"), false);

assert.equal(isUpcomingOrActiveCalendarShift(pending, now), false);
assert.equal(isUpcomingOrActiveCalendarShift(approved, now), true);
assert.equal(isVisibleParentCalendarShift(pending, now), true);
assert.equal(isVisibleParentCalendarShift(approved, now), true);

const all = [pending, approved, requestedAlias];

const pendingView = filterCalendarShiftsByView(all, "pending_sitter_approval", undefined, now);
assert.deepEqual(
  pendingView.map((s) => s.id).sort(),
  ["pending-1", "requested-1"]
);
assert.ok(!pendingView.some((s) => s.status === "approved"));

for (const view of ["today", "week", "month", "all"] as const) {
  const filtered = filterCalendarShiftsByView(all, view, { month: new Date().getMonth() + 1, year: new Date().getFullYear() }, now);
  assert.ok(
    !filtered.some((s) => isPendingSitterApprovalCalendarShift(s.status)),
    `${view} must not include pending sitter-approval requests`
  );
  assert.ok(
    filtered.some((s) => s.id === "approved-1"),
    `${view} must still include today's confirmed shift`
  );
}

const cancelled = shift({
  id: "cancelled-1",
  status: "cancelled",
  bookingDate: futureDate,
  startTime: `${futureDate}T18:00:00`,
  endTime: `${futureDate}T22:00:00`
});

assert.equal(isUpcomingOrActiveCalendarShift(cancelled, now), false);
assert.ok(
  !filterCalendarShiftsByView([approved, cancelled], "all", undefined, now).some((s) => s.id === "cancelled-1")
);

assert.ok(PARENT_CALENDAR_LOAD_STATUSES.includes("pending"));
assert.ok(PARENT_CALENDAR_LOAD_STATUSES.includes("approved"));
assert.deepEqual(
  CALENDAR_VIEW_OPTIONS.map((o) => o.value),
  ["today", "week", "month", "all"]
);
assert.ok(
  PARENT_CALENDAR_VIEW_OPTIONS.some(
    (o) => o.value === "pending_sitter_approval" && o.label === "משמרות שממתינות לאישור בייביסיטר"
  )
);

const panel = read("components/bookings/booking-calendar-panel.tsx");
assert.match(panel, /viewOptions = CALENDAR_VIEW_OPTIONS/);
assert.match(panel, /pending_sitter_approval/);
assert.match(panel, /ממתינה לאישור הבייביסיטר|title="משמרות שממתינות לאישור בייביסיטר"/);

const views = read("components/bookings/booking-calendar-views.tsx");
assert.match(views, /ממתינה לאישור הבייביסיטר/);

const parentCalendar = read("app/parent/calendar/page.tsx");
assert.match(parentCalendar, /PARENT_CALENDAR_VIEW_OPTIONS/);
assert.match(parentCalendar, /isVisibleParentCalendarShift/);
assert.match(parentCalendar, /first_name, last_name/);
assert.doesNotMatch(parentCalendar, /phone|national_id|id_number|military/);

function dateOffset(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year!, (month ?? 1) - 1, day);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const yesterday = dateOffset(today, -1);
const tomorrow = dateOffset(today, 1);
const todayMorning = shift({
  id: "today-morning",
  status: "approved",
  bookingDate: today,
  startTime: `${today}T09:00:00`,
  endTime: `${tomorrow}T12:00:00`
});
const todayEvening = shift({
  id: "today-evening",
  status: "approved",
  bookingDate: today,
  startTime: `${today}T18:00:00`,
  endTime: `${tomorrow}T12:00:00`
});
const yesterdayShift = shift({
  id: "yesterday-1",
  status: "approved",
  bookingDate: yesterday,
  startTime: `${yesterday}T18:00:00`,
  endTime: `${tomorrow}T12:00:00`
});
const tomorrowShift = shift({
  id: "tomorrow-1",
  status: "approved",
  bookingDate: tomorrow,
  startTime: `${tomorrow}T09:00:00`,
  endTime: `${tomorrow}T13:00:00`
});

const noShifts: Array<ReturnType<typeof shift>> = [];
assert.deepEqual(
  filterCalendarShiftsByView(noShifts, "today", undefined, now).map((s) => s.id),
  []
);
assert.deepEqual(
  filterCalendarShiftsByView([todayMorning], "today", undefined, now).map((s) => s.id),
  ["today-morning"]
);
assert.deepEqual(
  sortCalendarShiftsChronologically(
    filterCalendarShiftsByView([todayEvening, todayMorning], "today", undefined, now)
  ).map((s) => s.id),
  ["today-morning", "today-evening"]
);
assert.deepEqual(
  filterCalendarShiftsByView([yesterdayShift, tomorrowShift], "today", undefined, now).map((s) => s.id),
  []
);
assert.deepEqual(
  filterCalendarShiftsByView([yesterdayShift, tomorrowShift], "all", undefined, now)
    .map((s) => s.id)
    .sort(),
  ["tomorrow-1", "yesterday-1"]
);

const todayGridStart = views.indexOf("const PARENT_TODAY_EMPTY_MESSAGE");
const todayGridEnd = views.indexOf("export function WeekGridView");
const todayGrid = views.slice(todayGridStart, todayGridEnd);
assert.ok(todayGridStart >= 0 && todayGridEnd > todayGridStart);
assert.match(todayGrid, /sortCalendarShiftsChronologically\(shifts\)/);
assert.match(todayGrid, /לא נקבעו משמרות להיום/);
assert.doesNotMatch(todayGrid, /אין משמרות להיום/);
assert.doesNotMatch(todayGrid, /embeddedEmptyHint\("today"\)/);
assert.doesNotMatch(todayGrid, /DAY_START_HOUR|pad2\(hour\)|minHeight/);
assert.match(views.slice(0, todayGridStart), /אין משמרות להיום/);

const createBooking = read("lib/bookings/create-booking.ts");
assert.match(createBooking, /submit_booking_request/);
assert.match(createBooking, /row.status !== "pending"/);

const sitterPending = read("lib/bookings/sitter-pending-bookings.ts");
assert.match(sitterPending, /\.eq\("status", "pending"\)/);
assert.match(sitterPending, /status: Extract<BookingStatus, "approved" \| "rejected">/);

const parentDashboard = read("components/parent/parent-dashboard-client.tsx");
const bottomNav = read("components/bottom-nav.tsx");
assert.match(parentDashboard, /useParentPendingBookingCount/);
assert.match(parentDashboard, /href="\/parent\/calendar"/);
assert.match(parentDashboard, /PARENT_CALENDAR_BADGE_SLOT/);
assert.match(parentDashboard, /pendingSitterApprovalCount/);
assert.doesNotMatch(parentDashboard, /href="\/parent\/wallet"|href="\/parent\/history"|DASHBOARD_SHORTCUT_TILE/);
assert.doesNotMatch(bottomNav, /useParentPendingBookingCount|useCancellationAttention|pendingSitterApprovalCount/);
assert.match(bottomNav, /badgeSlot: PARENT_CALENDAR_BADGE_SLOT/);

const sitterDashboard = read("app/sitter/dashboard/page.tsx");
assert.match(sitterDashboard, /useSitterPendingBookingCount/);
assert.match(sitterDashboard, /pendingBookingCount/);
assert.match(sitterDashboard, /SITTER_SHIFTS_BADGE_SLOT/);
assert.doesNotMatch(sitterDashboard, /href="\/sitter\/shifts"|href="\/sitter\/wallet"|href="\/sitter\/availability"/);
assert.doesNotMatch(bottomNav, /useSitterPendingBookingCount|pendingBookingCount/);
assert.match(bottomNav, /badgeSlot: SITTER_SHIFTS_BADGE_SLOT/);

console.log("Parent pending sitter-approval calendar view checks passed.");
