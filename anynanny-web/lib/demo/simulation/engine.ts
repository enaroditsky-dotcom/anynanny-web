import { DEMO_CLOCK_ORIGIN_MS, DEMO_PARENT, DEMO_SITTERS } from "./fixtures";
import { reduceDemo } from "./reduce";
import { isParentArrivalWindowOpen, isSitterActivationWindowOpen } from "./windows";
import type {
  CreateDemoOptions,
  DemoAction,
  DemoPhase,
  DemoResult,
  DemoScenario,
  DemoScriptedJob,
  DemoSitter,
  DemoState
} from "./types";

export type { DemoPhase };

/**
 * In-memory simulation. Dispatch never performs a human action on behalf of
 * the scripted role, and the clock never reads the wall clock.
 */

function blankState(scenario: DemoScenario, generation: number): DemoState {
  return {
    scenario,
    humanRole: scenario === "parent_active" ? "parent" : "sitter",
    generation,
    clock: { nowMs: DEMO_CLOCK_ORIGIN_MS, paused: false },
    parent: DEMO_PARENT,
    sitters: DEMO_SITTERS,
    selectedSitterId: null,
    searchResultIds: null,
    scheduledShift: null,
    booking: null,
    arrivalWindowAnnounced: false,
    simulationCompleted: false,
    events: [],
    scriptQueue: []
  };
}

export function createDemoSimulation(scenario: DemoScenario, options: CreateDemoOptions = {}): DemoState {
  void options.authenticatedRole;
  const generation = options.generation ?? 1;
  const blank = blankState(scenario, generation);
  if (scenario === "parent_active") return blank;
  const seeded = reduceDemo(blank, { type: "seed_incoming_request" }, "scripted");
  if (!seeded.ok) {
    throw new Error(`Demo seed failed: ${seeded.reason}`);
  }
  return seeded.state;
}

export function dispatchDemo(state: DemoState, action: DemoAction): DemoResult {
  return reduceDemo(state, action, "human");
}

export function seekDemoClock(state: DemoState, nowMs: number): DemoResult {
  if (state.clock.paused) return { ok: false, reason: "paused", state };
  if (!Number.isFinite(nowMs) || nowMs < state.clock.nowMs) {
    return { ok: false, reason: "clock_rewind", state };
  }
  let next: DemoState = { ...state, clock: { ...state.clock, nowMs } };
  const shift = next.booking
    ? { startMs: next.booking.startMs, endMs: next.booking.endMs }
    : next.scheduledShift;
  if (
    !next.arrivalWindowAnnounced &&
    next.booking?.status === "approved" &&
    shift &&
    isParentArrivalWindowOpen(shift, nowMs)
  ) {
    next = {
      ...next,
      arrivalWindowAnnounced: true,
      events: [
        ...next.events,
        {
          type: "arrival_window_opened",
          atMs: nowMs,
          bookingId: next.booking.id,
          sitterId: next.booking.sitterId
        }
      ]
    };
  }
  return { ok: true, state: next };
}

export function advanceDemoClock(state: DemoState, deltaMs: number): DemoResult {
  if (state.clock.paused) return { ok: false, reason: "paused", state };
  if (!Number.isFinite(deltaMs) || deltaMs < 0) return { ok: false, reason: "clock_rewind", state };
  const sought = seekDemoClock(state, state.clock.nowMs + deltaMs);
  if (!sought.ok) return sought;
  return flushDueScripted(sought.state);
}

export function pauseDemo(state: DemoState): DemoState {
  if (state.clock.paused) return state;
  return { ...state, clock: { ...state.clock, paused: true } };
}

/** Clears pause and leaves queued scripted steps for the caller to apply one at a time. */
export function unpauseDemo(state: DemoState): DemoState {
  if (!state.clock.paused) return state;
  return { ...state, clock: { ...state.clock, paused: false } };
}

/** Unpauses and applies scripted actions that are already due. Does not move time. */
export function resumeDemo(state: DemoState): DemoResult {
  if (!state.clock.paused) return { ok: true, state };
  const running: DemoState = { ...state, clock: { ...state.clock, paused: false } };
  return flushDueScripted(running);
}

export function restartDemo(state: DemoState): DemoState {
  return createDemoSimulation(state.scenario, { generation: state.generation + 1 });
}

export function flushNextScripted(state: DemoState): DemoResult {
  if (state.clock.paused) return { ok: false, reason: "paused", state };
  const head = state.scriptQueue[0];
  if (!head) return { ok: true, state };
  if (head.generation === state.generation && head.readyAtMs > state.clock.nowMs) {
    return { ok: true, state };
  }
  const rest: DemoState = { ...state, scriptQueue: state.scriptQueue.slice(1) };
  if (head.generation !== state.generation) return { ok: true, state: rest };
  return reduceDemo(rest, head.action, "scripted");
}

export function flushDueScripted(state: DemoState): DemoResult {
  if (state.clock.paused) return { ok: false, reason: "paused", state };
  let current = state;
  for (let guard = 0; guard < 16; guard += 1) {
    const head = current.scriptQueue[0];
    if (!head || (head.generation === current.generation && head.readyAtMs > current.clock.nowMs)) {
      return { ok: true, state: current };
    }
    const applied = flushNextScripted(current);
    if (!applied.ok) {
      current = applied.state;
      continue;
    }
    if (applied.state === current) return { ok: true, state: current };
    current = applied.state;
  }
  return { ok: true, state: current };
}

export function commitScriptedJob(state: DemoState, scriptedJob: DemoScriptedJob): DemoResult {
  if (scriptedJob.generation !== state.generation) {
    return { ok: false, reason: "stale_scripted_action", state };
  }
  const head = state.scriptQueue[0];
  if (
    !head ||
    head.generation !== scriptedJob.generation ||
    head.readyAtMs !== scriptedJob.readyAtMs ||
    head.action.type !== scriptedJob.action.type
  ) {
    return { ok: false, reason: "stale_scripted_action", state };
  }
  return flushNextScripted(state);
}

export function readDemoElapsedMs(state: DemoState, nowMs = state.clock.nowMs): number {
  const started = state.booking?.timerStartedAtMs;
  if (started == null) return 0;
  const cap = state.booking?.timerStoppedAtMs ?? nowMs;
  return Math.max(0, cap - started);
}

export function readParentArrivalWindowOpen(state: DemoState, nowMs = state.clock.nowMs): boolean {
  const shift = state.booking
    ? { startMs: state.booking.startMs, endMs: state.booking.endMs }
    : state.scheduledShift;
  if (!shift) return false;
  return isParentArrivalWindowOpen(shift, nowMs);
}

export function readSitterActivationWindowOpen(state: DemoState, nowMs = state.clock.nowMs): boolean {
  const shift = state.booking
    ? { startMs: state.booking.startMs, endMs: state.booking.endMs }
    : state.scheduledShift;
  if (!shift) return false;
  return isSitterActivationWindowOpen(shift, nowMs);
}

export function listDemoSearchResults(state: DemoState): readonly DemoSitter[] {
  if (!state.searchResultIds) return [];
  return state.searchResultIds.flatMap((id) => {
    const sitter = DEMO_SITTERS.find((row) => row.id === id);
    return sitter ? [sitter] : [];
  });
}

export function deriveDemoPhase(state: DemoState): DemoPhase {
  if (state.simulationCompleted || state.booking?.paymentStatus === "paid") return "completed";
  const booking = state.booking;
  if (!booking) {
    if (state.selectedSitterId) return "sitter_selected";
    if (state.searchResultIds) return "results";
    return "dashboard";
  }
  switch (booking.status) {
    case "pending":
      return "pending";
    case "approved":
      return "approved";
    case "sitter_started":
      return "awaiting_parent_arrival_confirmation";
    case "parent_started":
      return "shift_live";
    case "sitter_ended":
      return "awaiting_parent_end_confirmation";
    case "completed":
      if (booking.parentRating == null) return "awaiting_parent_rating";
      if (booking.paymentStatus === "unpaid") return "awaiting_payment_report";
      if (booking.paymentStatus === "awaiting_sitter_confirmation") return "awaiting_sitter_confirmation";
      if (booking.paymentStatus === "awaiting_sitter_rating") return "awaiting_sitter_rating";
      return "completed";
    default:
      return "dashboard";
  }
}
