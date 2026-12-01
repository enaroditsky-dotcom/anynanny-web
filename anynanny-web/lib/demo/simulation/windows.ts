import {
  isNowWithinShiftActivationWindow,
  isNowWithinWaitingForSitterArrivalWindow
} from "../../bookings/booking-shift-ui";
import {
  SHIFT_ACTIVATION_LEAD_MS,
  WAITING_FOR_SITTER_ARRIVAL_LEAD_MS
} from "../../bookings/booking-shift-constants";
import type { DemoShift } from "./types";

export { SHIFT_ACTIVATION_LEAD_MS, WAITING_FOR_SITTER_ARRIVAL_LEAD_MS };

/**
 * `booking-shift-ui` and `booking-shift-constants` were checked before import.
 * Their transitive files are pure: constants, status normalize, date math,
 * stuck-shift flags, and missed-shift status checks. None import a database
 * client, a network call, or browser storage.
 *
 * `isBookingDueForParentActiveShiftUi` is intentionally not used. It calls
 * `isBookingDateToday`, which reads the real wall clock.
 */

function asWindowBooking(shift: DemoShift): { start_time: string; end_time: string } {
  return {
    start_time: new Date(shift.startMs).toISOString(),
    end_time: new Date(shift.endMs).toISOString()
  };
}

/** Parent waiting card: 30 minutes before start until scheduled end. */
export function isParentArrivalWindowOpen(shift: DemoShift, nowMs: number): boolean {
  return isNowWithinWaitingForSitterArrivalWindow(asWindowBooking(shift), nowMs);
}

/** Sitter Double-Shake: 10 minutes before start until scheduled end. */
export function isSitterActivationWindowOpen(shift: DemoShift, nowMs: number): boolean {
  return isNowWithinShiftActivationWindow(asWindowBooking(shift), nowMs);
}
