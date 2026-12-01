import { flushNextScripted, readDemoElapsedMs, seekDemoClock } from "../simulation/engine";
import { findDemoSitter } from "../simulation/fixtures";
import { SHIFT_ACTIVATION_LEAD_MS } from "../simulation/windows";
import type { DemoBooking, DemoState } from "../simulation/types";
import type { InteractiveDemoModel } from "./parent-flow";

/** Quiet virtual-clock travel. It is not a meaningful scripted action. */
export const DEMO_CLOCK_SEEK_REAL_MS = 800;

/** How long each meaningful automatic action stays on screen. */
export const DEMO_PACE_MS = {
  incomingRequest: 4000,
  bookingAcceptance: 4000,
  arrival: 5000,
  arrivalConfirmation: 4000,
  timerActivation: 3000,
  shiftAcceleration: 5000,
  completionRequest: 5000,
  completionConfirmation: 4000,
  rating: 4000,
  paymentReported: 4000,
  paymentReceipt: 4000,
  finalRating: 4000
} as const;

export type DemoPaceMark = "incoming" | "prelude" | "timer";

export type DemoPaceMarks = {
  incomingSeen: boolean;
  preludeSeen: boolean;
  timerIntroSeen: boolean;
};

export const DEMO_PACE_MARKS_FRESH: DemoPaceMarks = {
  incomingSeen: false,
  preludeSeen: false,
  timerIntroSeen: false
};

export const DEMO_PACE_MARKS_SEEN: DemoPaceMarks = {
  incomingSeen: true,
  preludeSeen: true,
  timerIntroSeen: true
};

export type DemoBeatPlan =
  | { kind: "wait" }
  | { kind: "hold"; mark: DemoPaceMark; notice: string; holdMs: number }
  | { kind: "accelerate"; untilMs: number; durationRealMs: number; notice: string; holdMs: number }
  | { kind: "flush"; notice: string; holdMs: number };

export function planDemoBeat(state: DemoState | null, marks: DemoPaceMarks = DEMO_PACE_MARKS_FRESH): DemoBeatPlan {
  if (!state || state.clock.paused || !state.booking || state.simulationCompleted) return { kind: "wait" };
  const booking = state.booking;
  const now = state.clock.nowMs;
  const activationAt = booking.startMs - SHIFT_ACTIVATION_LEAD_MS;
  const due = state.scriptQueue[0];
  const dueNow = Boolean(due && due.generation === state.generation && due.readyAtMs <= now);

  if (booking.paymentStatus === "paid") return { kind: "wait" };

  if (booking.status === "pending" && state.humanRole === "sitter") {
    if (!marks.incomingSeen) {
      return { kind: "hold", mark: "incoming", notice: "התקבלה בקשה חדשה מההורה.", holdMs: DEMO_PACE_MS.incomingRequest };
    }
    return { kind: "wait" };
  }

  if (booking.status === "pending" && state.humanRole === "parent" && due?.action.type === "accept_booking") {
    if (!marks.preludeSeen) {
      return {
        kind: "hold",
        mark: "prelude",
        notice: "הבייביסיטרית קיבלה את הבקשה שלך.",
        holdMs: DEMO_PACE_MS.incomingRequest
      };
    }
    return { kind: "flush", notice: "הבייביסיטרית אישרה את המשמרת.", holdMs: DEMO_PACE_MS.bookingAcceptance };
  }

  if (booking.status === "approved") {
    if (now < activationAt) {
      return { kind: "accelerate", untilMs: activationAt, durationRealMs: DEMO_CLOCK_SEEK_REAL_MS, notice: "", holdMs: 0 };
    }
    if (state.humanRole === "parent" && dueNow && due?.action.type === "mark_sitter_arrived") {
      return { kind: "flush", notice: "הבייביסיטרית הגיעה.", holdMs: DEMO_PACE_MS.arrival };
    }
    return { kind: "wait" };
  }

  if (booking.status === "sitter_started" && state.humanRole === "sitter" && dueNow) {
    return { kind: "flush", notice: "ההורה אישר את הגעתך.", holdMs: DEMO_PACE_MS.arrivalConfirmation };
  }

  if (booking.status === "parent_started") {
    if (now < booking.endMs) {
      if (!marks.timerIntroSeen) {
        return { kind: "hold", mark: "timer", notice: "שעון המשמרת מתחיל לפעול.", holdMs: DEMO_PACE_MS.timerActivation };
      }
      return {
        kind: "accelerate",
        untilMs: booking.endMs,
        durationRealMs: DEMO_PACE_MS.shiftAcceleration,
        notice: "המשמרת מתקדמת.",
        holdMs: 0
      };
    }
    if (state.humanRole === "parent" && dueNow && due?.action.type === "request_shift_end") {
      return { kind: "flush", notice: "הבייביסיטרית ביקשה לסיים את המשמרת.", holdMs: DEMO_PACE_MS.completionRequest };
    }
    return { kind: "wait" };
  }

  if (booking.status === "sitter_ended" && state.humanRole === "sitter" && dueNow) {
    return { kind: "flush", notice: "ההורה אישר את סיום המשמרת.", holdMs: DEMO_PACE_MS.completionConfirmation };
  }

  if (booking.status === "completed" && booking.parentRating == null && state.humanRole === "sitter" && dueNow) {
    return { kind: "flush", notice: "ההורה שלח לך דירוג.", holdMs: DEMO_PACE_MS.rating };
  }

  if (
    booking.status === "completed" &&
    booking.parentRating != null &&
    booking.paymentStatus === "unpaid" &&
    state.humanRole === "sitter" &&
    dueNow
  ) {
    return { kind: "flush", notice: "ההורה דיווח על ביצוע התשלום.", holdMs: DEMO_PACE_MS.paymentReported };
  }

  if (booking.paymentStatus === "awaiting_sitter_confirmation" && state.humanRole === "parent" && dueNow) {
    return { kind: "flush", notice: "הבייביסיטרית אישרה שקיבלה את התשלום.", holdMs: DEMO_PACE_MS.paymentReceipt };
  }

  if (booking.paymentStatus === "awaiting_sitter_rating" && state.humanRole === "parent" && dueNow) {
    return { kind: "flush", notice: "הבייביסיטרית דירגה את המשפחה.", holdMs: DEMO_PACE_MS.finalRating };
  }

  if (dueNow && due?.action.type === "mark_paid") {
    return { kind: "flush", notice: "", holdMs: 0 };
  }

  return { kind: "wait" };
}

export function demoPlanKey(state: DemoState | null): string {
  if (!state) return "none";
  const plan = planDemoBeat(state);
  const head = state.scriptQueue[0];
  const target = plan.kind === "accelerate" ? plan.untilMs : "";
  return [
    state.generation,
    state.clock.paused ? "paused" : "running",
    state.booking?.status ?? "none",
    state.booking?.paymentStatus ?? "none",
    state.booking?.parentRating ?? "",
    state.booking?.sitterRating ?? "",
    plan.kind,
    target,
    head?.action.type ?? "",
    head?.readyAtMs ?? ""
  ].join("|");
}

export function applyVirtualSeek(
  model: InteractiveDemoModel,
  nowMs: number,
  options: { flush?: boolean; notice?: string } = {}
): InteractiveDemoModel {
  if (!model.engine) return model;
  const sought = seekDemoClock(model.engine, nowMs);
  let state = sought.state;
  if (options.flush) {
    const flushed = flushNextScripted(state);
    state = flushed.state;
  }
  return place(model, state, options.notice);
}

export function applyPlannedBeat(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine) return model;
  const plan = planDemoBeat(model.engine, DEMO_PACE_MARKS_SEEN);
  if (plan.kind === "wait" || plan.kind === "hold") return model;
  if (plan.kind === "accelerate") {
    return applyVirtualSeek(model, plan.untilMs, { flush: true, notice: plan.notice || undefined });
  }
  const flushed = flushNextScripted(model.engine);
  return place(model, flushed.state, plan.notice || undefined);
}

export function fictionalElapsedSeconds(state: DemoState): number {
  return Math.max(0, Math.round(readDemoElapsedMs(state) / 1000));
}

export function fictionalShiftAmountNis(state: DemoState): number {
  const booking = state.booking;
  if (!booking) return 0;
  const sitter = findDemoSitter(booking.sitterId);
  if (!sitter) return 0;
  const elapsedMs = readDemoElapsedMs(state);
  const durationMs = elapsedMs > 0 ? elapsedMs : Math.max(0, booking.endMs - booking.startMs);
  return Math.round(sitter.hourlyRateNis * (durationMs / 3_600_000) * 100) / 100;
}

export function displayedSitterRating(
  sitter: { rating: number; reviewCount: number },
  booking: DemoBooking | null
): { rating: number; reviewCount: number } {
  if (!booking || booking.parentRating == null) {
    return { rating: sitter.rating, reviewCount: sitter.reviewCount };
  }
  const reviewCount = sitter.reviewCount + 1;
  const rating = (sitter.rating * sitter.reviewCount + booking.parentRating) / reviewCount;
  return { rating: Math.round(rating * 10) / 10, reviewCount };
}

export function formatDemoElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = String(Math.floor(safe / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((safe % 3600) / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${hours}:${minutes}:${secs}`;
}

function place(model: InteractiveDemoModel, state: DemoState, notice?: string): InteractiveDemoModel {
  const paid = state.booking?.paymentStatus === "paid" || state.simulationCompleted;
  const screen = paid ? "complete" : model.screen === "booking" ? "dashboard" : model.screen;
  return {
    ...model,
    engine: state,
    screen,
    formError: null,
    mobileNotice: notice === undefined ? model.mobileNotice : notice
  };
}
