/**
 * Shared interactive-demo types.
 *
 * This module is in-memory only. It is not mounted on a route and it does not
 * read authentication, a database client, or production storage.
 *
 * The public route lives outside this module. This file stays free of React and routes.
 */

export const INTERACTIVE_DEMO_ROUTE = "/interactive-demo" as const;

export const INTERACTIVE_DEMO_NAV_LABEL = "🎬 לנסות דמו" as const;

export type DemoScenario = "parent_active" | "sitter_active";

export type DemoRole = "parent" | "sitter";

/** Ignored on purpose. Demo role follows the scenario, never a signed-in role. */
export type IgnoredAuthenticatedRole = DemoRole | null;

export type DemoBookingStatus =
  | "pending"
  | "approved"
  | "sitter_started"
  | "parent_started"
  | "sitter_ended"
  | "completed";

/** Manual cash settlement only. Processor checkout is not part of the demo. */
export type DemoPaymentStatus =
  | "unpaid"
  | "awaiting_sitter_confirmation"
  | "awaiting_sitter_rating"
  | "paid";

export type DemoEventType =
  | "search_completed"
  | "booking_request_sent"
  | "incoming_request_received"
  | "booking_accepted"
  | "arrival_window_opened"
  | "babysitter_arrived"
  | "arrival_confirmed"
  | "shift_started"
  | "shift_ended"
  | "end_confirmed"
  | "parent_rating_submitted"
  | "fictional_payment_reported"
  | "payment_receipt_confirmed"
  | "babysitter_rating_submitted"
  | "simulation_completed";

export type DemoEvent = {
  type: DemoEventType;
  atMs: number;
  bookingId: string | null;
  sitterId: string | null;
};

export type DemoSitter = {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  yearsExperience: number;
  hourlyRateNis: number;
  rating: number;
  reviewCount: number;
  description: string;
  workingCity: string;
};

export type DemoParent = {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  city: string;
  childrenCount: number;
  childrenAges: string;
  description: string;
  publicId: string;
};

export type DemoShift = {
  startMs: number;
  endMs: number;
};

/**
 * Required parent-search fields match the product gate (city, dates, clocks).
 * Optional filters are accepted and ignored: results stay the same 10 sitters.
 */
export type DemoSearchInput = {
  selectedCity: string;
  searchDate: string;
  searchEndDate: string;
  searchStartHour: string;
  searchStartMinute: string;
  searchEndHour: string;
  searchEndMinute: string;
  minRating?: number | null;
  maxHourlyRateNis?: number | null;
  minExperienceYears?: number | null;
  verifiedOnly?: boolean;
  favoritesOnly?: boolean;
};

export type DemoAction =
  | { type: "search"; input: DemoSearchInput }
  | { type: "select_sitter"; sitterId: string }
  | { type: "send_booking_request" }
  | { type: "seed_incoming_request" }
  | { type: "accept_booking" }
  | { type: "mark_sitter_arrived" }
  | { type: "confirm_arrival" }
  | { type: "request_shift_end" }
  | { type: "confirm_shift_end" }
  | { type: "submit_parent_rating"; stars: number }
  | { type: "report_cash_payment" }
  | { type: "confirm_payment_receipt" }
  | { type: "submit_sitter_rating"; stars: number }
  | { type: "mark_paid" };

export type DemoActionType = DemoAction["type"];

export type DemoActorMode = "human" | "scripted";

export type DemoScriptedJob = {
  generation: number;
  readyAtMs: number;
  action: DemoAction;
};

export type DemoBooking = {
  id: string;
  parentId: string;
  sitterId: string;
  status: DemoBookingStatus;
  paymentStatus: DemoPaymentStatus;
  paymentMethod: "cash" | null;
  startMs: number;
  endMs: number;
  timerStartedAtMs: number | null;
  timerStoppedAtMs: number | null;
  parentRating: number | null;
  sitterRating: number | null;
};

export type DemoClock = {
  nowMs: number;
  paused: boolean;
};

export type DemoState = {
  scenario: DemoScenario;
  humanRole: DemoRole;
  generation: number;
  clock: DemoClock;
  parent: DemoParent;
  sitters: readonly DemoSitter[];
  selectedSitterId: string | null;
  searchResultIds: readonly string[] | null;
  scheduledShift: DemoShift | null;
  booking: DemoBooking | null;
  arrivalWindowAnnounced: boolean;
  simulationCompleted: boolean;
  events: readonly DemoEvent[];
  scriptQueue: readonly DemoScriptedJob[];
};

export type DemoResult =
  | { ok: true; state: DemoState }
  | { ok: false; reason: string; message?: string; state: DemoState };

export type CreateDemoOptions = {
  generation?: number;
  authenticatedRole?: IgnoredAuthenticatedRole;
};

export type DemoPhase =
  | "dashboard"
  | "results"
  | "sitter_selected"
  | "pending"
  | "approved"
  | "awaiting_parent_arrival_confirmation"
  | "shift_live"
  | "awaiting_parent_end_confirmation"
  | "awaiting_parent_rating"
  | "awaiting_payment_report"
  | "awaiting_sitter_confirmation"
  | "awaiting_sitter_rating"
  | "completed";
