import {
  DEMO_CANONICAL_SHIFT,
  DEMO_CONTROLLED_SITTER_ID,
  DEMO_PARENT_ID,
  DEMO_SITTER_IDS,
  validateDemoSearch
} from "./fixtures";
import {
  SHIFT_ACTIVATION_LEAD_MS,
  isParentArrivalWindowOpen,
  isSitterActivationWindowOpen
} from "./windows";
import type {
  DemoAction,
  DemoActionType,
  DemoActorMode,
  DemoBooking,
  DemoEvent,
  DemoEventType,
  DemoResult,
  DemoRole,
  DemoScriptedJob,
  DemoState
} from "./types";

/**
 * One reducer for both scenarios.
 *
 * Parent-active: parent actions are human, babysitter actions are scripted.
 * Sitter-active: babysitter actions are human, parent actions are scripted.
 * `mark_paid` is an engine consequence of the babysitter rating. It is never
 * a human action, and it is rejected until that rating exists.
 *
 * Booking `completed` only means the shift ended. Payment stays `unpaid`
 * until the parent has rated and reported fictional cash.
 */

const ACTION_ROLE: Record<DemoActionType, DemoRole | "engine"> = {
  search: "parent",
  select_sitter: "parent",
  send_booking_request: "parent",
  seed_incoming_request: "engine",
  accept_booking: "sitter",
  mark_sitter_arrived: "sitter",
  confirm_arrival: "parent",
  request_shift_end: "sitter",
  confirm_shift_end: "parent",
  submit_parent_rating: "parent",
  report_cash_payment: "parent",
  confirm_payment_receipt: "sitter",
  submit_sitter_rating: "sitter",
  mark_paid: "engine"
};

function fail(state: DemoState, reason: string, message?: string): DemoResult {
  return message ? { ok: false, reason, message, state } : { ok: false, reason, state };
}

function succeed(state: DemoState, action: DemoActionType): DemoResult {
  return { ok: true, state: enqueue(state, followUps(state, action)) };
}

function enqueue(state: DemoState, jobs: readonly DemoScriptedJob[]): DemoState {
  if (jobs.length === 0) return state;
  return { ...state, scriptQueue: [...state.scriptQueue, ...jobs] };
}

function job(state: DemoState, readyAtMs: number, action: DemoAction): DemoScriptedJob {
  return { generation: state.generation, readyAtMs, action };
}

function followUps(state: DemoState, action: DemoActionType): DemoScriptedJob[] {
  const now = state.clock.nowMs;
  const start = state.booking?.startMs;
  const end = state.booking?.endMs;

  if (action === "submit_sitter_rating") {
    return [job(state, now, { type: "mark_paid" })];
  }

  if (state.humanRole === "parent") {
    if (action === "send_booking_request") return [job(state, now, { type: "accept_booking" })];
    if (action === "accept_booking" && start != null) {
      return [job(state, Math.max(now, start - SHIFT_ACTIVATION_LEAD_MS), { type: "mark_sitter_arrived" })];
    }
    if (action === "confirm_arrival" && end != null) {
      return [job(state, Math.max(now, end), { type: "request_shift_end" })];
    }
    if (action === "report_cash_payment") return [job(state, now, { type: "confirm_payment_receipt" })];
    if (action === "confirm_payment_receipt") {
      return [job(state, now, { type: "submit_sitter_rating", stars: 5 })];
    }
    return [];
  }

  if (action === "mark_sitter_arrived") return [job(state, now, { type: "confirm_arrival" })];
  if (action === "request_shift_end") return [job(state, now, { type: "confirm_shift_end" })];
  if (action === "confirm_shift_end") return [job(state, now, { type: "submit_parent_rating", stars: 5 })];
  if (action === "submit_parent_rating") return [job(state, now, { type: "report_cash_payment" })];
  return [];
}

function authorize(state: DemoState, action: DemoAction, mode: DemoActorMode): string | null {
  const role = ACTION_ROLE[action.type];
  if (role === "engine") return mode === "scripted" ? null : "engine_only";
  if (mode === "human" && role !== state.humanRole) return "wrong_role";
  if (mode === "scripted" && role === state.humanRole) return "human_action_required";
  return null;
}

function event(
  state: DemoState,
  type: DemoEventType,
  ids?: { bookingId?: string | null; sitterId?: string | null }
): DemoEvent {
  return {
    type,
    atMs: state.clock.nowMs,
    bookingId: ids?.bookingId ?? state.booking?.id ?? null,
    sitterId: ids?.sitterId ?? state.booking?.sitterId ?? state.selectedSitterId
  };
}

function withEvent(state: DemoState, type: DemoEventType, ids?: { bookingId?: string | null; sitterId?: string | null }): DemoEvent[] {
  return [...state.events, event(state, type, ids)];
}

function explicitStars(stars: number): boolean {
  return Number.isInteger(stars) && stars >= 1 && stars <= 5;
}

function ratingAllowed(mode: DemoActorMode, stars: number): string | null {
  if (mode === "scripted" && stars !== 5) return "scripted_rating_must_be_five";
  if (!explicitStars(stars)) return "rating_required";
  return null;
}

function makeBooking(state: DemoState, sitterId: string, shiftStart: number, shiftEnd: number): DemoBooking {
  return {
    id: `demo-booking-${state.scenario}-${sitterId}`,
    parentId: DEMO_PARENT_ID,
    sitterId,
    status: "pending",
    paymentStatus: "unpaid",
    paymentMethod: null,
    startMs: shiftStart,
    endMs: shiftEnd,
    timerStartedAtMs: null,
    timerStoppedAtMs: null,
    parentRating: null,
    sitterRating: null
  };
}

function shiftOf(state: DemoState): { startMs: number; endMs: number } | null {
  if (state.booking) return { startMs: state.booking.startMs, endMs: state.booking.endMs };
  return state.scheduledShift;
}

export function reduceDemo(state: DemoState, action: DemoAction, mode: DemoActorMode): DemoResult {
  if (state.simulationCompleted && action.type !== "seed_incoming_request") {
    return fail(state, "simulation_completed");
  }

  const denied = authorize(state, action, mode);
  if (denied) return fail(state, denied);

  switch (action.type) {
    case "search": {
      if (state.booking) return fail(state, "invalid_status");
      const validated = validateDemoSearch(action.input, state.clock.nowMs);
      if (!validated.ok) return fail(state, "search_invalid", validated.message);
      return succeed(
        {
          ...state,
          scheduledShift: validated.shift,
          searchResultIds: DEMO_SITTER_IDS,
          events: withEvent(state, "search_completed", { bookingId: null, sitterId: null })
        },
        action.type
      );
    }

    case "select_sitter": {
      if (state.booking) return fail(state, "sitter_locked");
      if (!state.searchResultIds) return fail(state, "search_required");
      if (!state.searchResultIds.includes(action.sitterId)) return fail(state, "unknown_sitter");
      return succeed({ ...state, selectedSitterId: action.sitterId }, action.type);
    }

    case "send_booking_request": {
      if (state.booking) return fail(state, "invalid_status");
      if (!state.selectedSitterId) return fail(state, "sitter_required");
      if (!state.scheduledShift) return fail(state, "search_required");
      if (!state.searchResultIds?.includes(state.selectedSitterId)) return fail(state, "unknown_sitter");
      const booking = makeBooking(
        state,
        state.selectedSitterId,
        state.scheduledShift.startMs,
        state.scheduledShift.endMs
      );
      const drafted = { ...state, booking };
      return succeed(
        {
          ...drafted,
          events: [
            ...state.events,
            event(drafted, "booking_request_sent"),
            event(drafted, "incoming_request_received")
          ]
        },
        action.type
      );
    }

    case "seed_incoming_request": {
      if (state.scenario !== "sitter_active") return fail(state, "wrong_scenario");
      if (state.booking) return fail(state, "booking_exists");
      const booking = makeBooking(
        state,
        DEMO_CONTROLLED_SITTER_ID,
        DEMO_CANONICAL_SHIFT.startMs,
        DEMO_CANONICAL_SHIFT.endMs
      );
      const drafted: DemoState = {
        ...state,
        selectedSitterId: DEMO_CONTROLLED_SITTER_ID,
        scheduledShift: DEMO_CANONICAL_SHIFT,
        booking
      };
      return succeed(
        {
          ...drafted,
          events: [
            ...state.events,
            event(drafted, "booking_request_sent"),
            event(drafted, "incoming_request_received")
          ]
        },
        action.type
      );
    }

    case "accept_booking": {
      if (state.booking?.status !== "pending") return fail(state, "invalid_status");
      const booking: DemoBooking = { ...state.booking, status: "approved" };
      const drafted: DemoState = { ...state, booking };
      const events = withEvent(drafted, "booking_accepted");
      const shift = shiftOf(drafted);
      const announce =
        !drafted.arrivalWindowAnnounced &&
        shift != null &&
        isParentArrivalWindowOpen(shift, drafted.clock.nowMs);
      return succeed(
        {
          ...drafted,
          arrivalWindowAnnounced: drafted.arrivalWindowAnnounced || announce,
          events: announce ? [...events, event(drafted, "arrival_window_opened")] : events
        },
        action.type
      );
    }

    case "mark_sitter_arrived": {
      if (state.booking?.status !== "approved") return fail(state, "invalid_status");
      const shift = shiftOf(state);
      if (!shift || !isSitterActivationWindowOpen(shift, state.clock.nowMs)) {
        return fail(state, "activation_window_closed");
      }
      const booking: DemoBooking = { ...state.booking, status: "sitter_started" };
      const drafted: DemoState = { ...state, booking };
      return succeed({ ...drafted, events: withEvent(drafted, "babysitter_arrived") }, action.type);
    }

    case "confirm_arrival": {
      if (state.booking?.status !== "sitter_started") return fail(state, "invalid_status");
      const booking: DemoBooking = {
        ...state.booking,
        status: "parent_started",
        timerStartedAtMs: state.clock.nowMs
      };
      const drafted: DemoState = { ...state, booking };
      return succeed(
        {
          ...drafted,
          events: [...withEvent(drafted, "arrival_confirmed"), event(drafted, "shift_started")]
        },
        action.type
      );
    }

    case "request_shift_end": {
      if (state.booking?.status !== "parent_started") return fail(state, "invalid_status");
      if (state.booking.timerStartedAtMs == null) return fail(state, "timer_not_started");
      const booking: DemoBooking = {
        ...state.booking,
        status: "sitter_ended",
        timerStoppedAtMs: state.clock.nowMs
      };
      const drafted: DemoState = { ...state, booking };
      return succeed({ ...drafted, events: withEvent(drafted, "shift_ended") }, action.type);
    }

    case "confirm_shift_end": {
      if (state.booking?.status !== "sitter_ended") return fail(state, "invalid_status");
      const booking: DemoBooking = { ...state.booking, status: "completed" };
      const drafted: DemoState = { ...state, booking };
      return succeed({ ...drafted, events: withEvent(drafted, "end_confirmed") }, action.type);
    }

    case "submit_parent_rating": {
      if (state.booking?.status !== "completed") return fail(state, "shift_not_completed");
      if (state.booking.parentRating != null) return fail(state, "already_rated");
      const starsError = ratingAllowed(mode, action.stars);
      if (starsError) return fail(state, starsError);
      const booking: DemoBooking = { ...state.booking, parentRating: action.stars };
      const drafted: DemoState = { ...state, booking };
      return succeed({ ...drafted, events: withEvent(drafted, "parent_rating_submitted") }, action.type);
    }

    case "report_cash_payment": {
      if (state.booking?.status !== "completed") return fail(state, "shift_not_completed");
      if (state.booking.parentRating == null) return fail(state, "parent_rating_required");
      if (state.booking.paymentStatus !== "unpaid") return fail(state, "invalid_payment_status");
      const booking: DemoBooking = {
        ...state.booking,
        paymentStatus: "awaiting_sitter_confirmation",
        paymentMethod: "cash"
      };
      const drafted: DemoState = { ...state, booking };
      return succeed({ ...drafted, events: withEvent(drafted, "fictional_payment_reported") }, action.type);
    }

    case "confirm_payment_receipt": {
      if (state.booking?.paymentStatus !== "awaiting_sitter_confirmation") {
        return fail(state, "invalid_payment_status");
      }
      const booking: DemoBooking = { ...state.booking, paymentStatus: "awaiting_sitter_rating" };
      const drafted: DemoState = { ...state, booking };
      return succeed({ ...drafted, events: withEvent(drafted, "payment_receipt_confirmed") }, action.type);
    }

    case "submit_sitter_rating": {
      if (state.booking?.paymentStatus !== "awaiting_sitter_rating") {
        return fail(state, "invalid_payment_status");
      }
      if (state.booking.sitterRating != null) return fail(state, "already_rated");
      const starsError = ratingAllowed(mode, action.stars);
      if (starsError) return fail(state, starsError);
      const booking: DemoBooking = { ...state.booking, sitterRating: action.stars };
      const drafted: DemoState = { ...state, booking };
      return succeed({ ...drafted, events: withEvent(drafted, "babysitter_rating_submitted") }, action.type);
    }

    case "mark_paid": {
      if (state.booking?.status !== "completed") return fail(state, "shift_not_completed");
      if (state.booking.sitterRating == null) return fail(state, "sitter_rating_required");
      if (state.booking.paymentStatus !== "awaiting_sitter_rating") {
        return fail(state, "invalid_payment_status");
      }
      const booking: DemoBooking = { ...state.booking, paymentStatus: "paid" };
      const drafted: DemoState = { ...state, booking, simulationCompleted: true };
      return succeed({ ...drafted, events: withEvent(drafted, "simulation_completed") }, action.type);
    }

    default: {
      const unexpected: never = action;
      return fail(state, `unsupported_${(unexpected as DemoAction).type}`);
    }
  }
}
