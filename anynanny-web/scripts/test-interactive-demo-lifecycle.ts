import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_SITTERS, findDemoSitter } from "../lib/demo/simulation/fixtures";
import { readSitterActivationWindowOpen } from "../lib/demo/simulation/engine";
import {
  acceptIncomingBooking,
  chooseParentRole,
  chooseSitterRole,
  confirmDemoPaymentReceipt,
  confirmParentArrival,
  confirmParentShiftEnd,
  createInteractiveDemoModel,
  goToSearch,
  markDemoArrival,
  openSitterProfile,
  pauseInteractiveDemo,
  reportCashPayment,
  requestDemoShiftEnd,
  restartInteractiveDemo,
  resumeInteractiveDemo,
  returnToRoleSelection,
  sendBookingRequest,
  submitParentRating,
  submitParentSearch,
  submitSitterFamilyRating,
  tryOtherRole
} from "../lib/demo/shell/parent-flow";
import { resolveDemoExitPath } from "../lib/demo/shell/exit-path";
import {
  applyPlannedBeat,
  DEMO_PACE_MARKS_FRESH,
  DEMO_PACE_MARKS_SEEN,
  DEMO_PACE_MS,
  displayedSitterRating,
  fictionalElapsedSeconds,
  fictionalShiftAmountNis,
  planDemoBeat
} from "../lib/demo/shell/shift-plan";
import type { InteractiveDemoModel } from "../lib/demo/shell/parent-flow";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const fixtureRatings = DEMO_SITTERS.map((sitter) => ({
  id: sitter.id,
  rating: sitter.rating,
  reviewCount: sitter.reviewCount
}));

function runUntilPaid(
  model: InteractiveDemoModel,
  act: (current: InteractiveDemoModel) => InteractiveDemoModel | null
): { model: InteractiveDemoModel; steps: string[] } {
  const steps: string[] = [];
  let current = model;
  for (let guard = 0; guard < 40; guard += 1) {
    if (current.engine?.booking?.paymentStatus === "paid") return { model: current, steps };
    const plan = planDemoBeat(current.engine, DEMO_PACE_MARKS_SEEN);
    if (plan.kind !== "wait" && plan.kind !== "hold") {
      const next = applyPlannedBeat(current);
      assert.notEqual(next, current);
      current = next;
      continue;
    }
    const booking = current.engine?.booking;
    assert.ok(booking, "human step without a booking");
    steps.push(
      `${booking.status}:${booking.paymentStatus}:${booking.parentRating ?? "-"}:${booking.sitterRating ?? "-"}:${current.engine?.humanRole}`
    );
    const acted = act(current);
    assert.ok(acted, `no human action for ${steps.at(-1)}`);
    assert.equal(acted.formError, null, acted.formError ?? "");
    current = acted;
  }
  throw new Error(`lifecycle did not reach paid: ${current.engine?.booking?.status}`);
}

const searched = submitParentSearch(goToSearch(chooseParentRole(createInteractiveDemoModel())));
assert.equal(searched.screen, "results");
const listed = searched.engine?.searchResultIds ?? [];
assert.equal(listed.length, 10);

const requested = sendBookingRequest(openSitterProfile(searched, "demo-sitter-07"));
assert.equal(requested.screen, "dashboard");
assert.equal(requested.engine?.booking?.status, "pending");
assert.equal(requested.engine?.booking?.sitterId, "demo-sitter-07");
assert.equal(requested.engine?.humanRole, "parent");
assert.equal(requested.engine?.scriptQueue[0]?.action.type, "accept_booking");
assert.equal(requested.mobileNotice, "הבייביסיטרית קיבלה את הבקשה שלך.");

const prelude = planDemoBeat(requested.engine, DEMO_PACE_MARKS_FRESH);
assert.equal(prelude.kind, "hold");
assert.equal(prelude.kind === "hold" ? prelude.holdMs : 0, DEMO_PACE_MS.incomingRequest);
assert.equal(prelude.kind === "hold" ? prelude.notice : "", "הבייביסיטרית קיבלה את הבקשה שלך.");
const acceptance = planDemoBeat(requested.engine, { ...DEMO_PACE_MARKS_FRESH, preludeSeen: true });
assert.equal(acceptance.kind, "flush");
assert.equal(acceptance.kind === "flush" ? acceptance.holdMs : 0, DEMO_PACE_MS.bookingAcceptance);
assert.equal(acceptance.kind === "flush" ? acceptance.notice : "", "הבייביסיטרית אישרה את המשמרת.");

const approved = applyPlannedBeat(requested);
assert.equal(approved.engine?.booking?.status, "approved");

const blockedArrival = markDemoArrival(approved);
assert.equal(blockedArrival.engine?.booking?.status, "approved");
assert.ok(blockedArrival.formError);

const paused = pauseInteractiveDemo(approved);
assert.equal(planDemoBeat(paused.engine).kind, "wait");
const pausedBeat = applyPlannedBeat(paused);
assert.equal(pausedBeat.engine?.clock.nowMs, paused.engine?.clock.nowMs);
assert.equal(pausedBeat.engine?.booking?.status, "approved");
const resumed = resumeInteractiveDemo(paused);
assert.equal(resumed.engine?.clock.paused, false);
assert.equal(resumed.engine?.booking?.status, "approved");
assert.equal(resumed.engine?.booking?.sitterId, "demo-sitter-07");
assert.equal(resumed.engine?.scriptQueue[0]?.action.type, "mark_sitter_arrived");
const arrived = applyPlannedBeat(resumed);
assert.equal(arrived.engine?.booking?.status, "sitter_started");
const started = confirmParentArrival(arrived);
const timer = planDemoBeat(started.engine, DEMO_PACE_MARKS_FRESH);
assert.equal(timer.kind, "hold");
assert.equal(timer.kind === "hold" ? timer.holdMs : 0, DEMO_PACE_MS.timerActivation);
assert.equal(timer.kind === "hold" ? timer.notice : "", "שעון המשמרת מתחיל לפעול.");
const running = planDemoBeat(started.engine, { ...DEMO_PACE_MARKS_FRESH, timerIntroSeen: true });
assert.equal(running.kind, "accelerate");
assert.equal(running.kind === "accelerate" ? running.durationRealMs : 0, DEMO_PACE_MS.shiftAcceleration);
assert.equal(running.kind === "accelerate" ? running.notice : "", "המשמרת מתקדמת.");

const parentRun = runUntilPaid(resumed, (current) => {
  const booking = current.engine?.booking;
  if (!booking) return null;
  if (booking.status === "sitter_started") return confirmParentArrival(current);
  if (booking.status === "sitter_ended") return confirmParentShiftEnd(current);
  if (booking.status === "completed" && booking.parentRating == null) return submitParentRating(current, 4);
  if (booking.paymentStatus === "unpaid") return reportCashPayment(current);
  return null;
});

assert.deepEqual(parentRun.steps, [
  "sitter_started:unpaid:-:-:parent",
  "sitter_ended:unpaid:-:-:parent",
  "completed:unpaid:-:-:parent",
  "completed:unpaid:4:-:parent"
]);
const parentBooking = parentRun.model.engine?.booking;
assert.equal(parentBooking?.paymentStatus, "paid");
assert.equal(parentBooking?.sitterId, "demo-sitter-07");
assert.equal(parentBooking?.parentRating, 4);
assert.equal(parentBooking?.sitterRating, 5);
assert.equal(parentRun.model.screen, "complete");
assert.equal(parentRun.model.engine?.simulationCompleted, true);

const parentSitter = findDemoSitter("demo-sitter-07");
assert.ok(parentSitter);
const parentElapsed = fictionalElapsedSeconds(parentRun.model.engine!);
const parentAmount = fictionalShiftAmountNis(parentRun.model.engine!);
assert.equal(parentElapsed, 7800);
assert.equal(parentAmount, Math.round(parentSitter.hourlyRateNis * (parentElapsed / 3600) * 100) / 100);
const parentShown = displayedSitterRating(parentSitter, parentBooking ?? null);
assert.equal(parentShown.reviewCount, parentSitter.reviewCount + 1);
assert.equal(
  parentShown.rating,
  Math.round(((parentSitter.rating * parentSitter.reviewCount + 4) / parentShown.reviewCount) * 10) / 10
);

const restarted = restartInteractiveDemo(parentRun.model);
assert.equal(restarted.screen, "dashboard");
assert.equal(restarted.engine?.booking, null);
assert.equal(restarted.engine?.scenario, "parent_active");
assert.ok((restarted.engine?.generation ?? 0) > (parentRun.model.engine?.generation ?? 0));
const other = tryOtherRole(parentRun.model);
assert.equal(other.engine?.humanRole, "sitter");
assert.equal(other.engine?.scenario, "sitter_active");
assert.equal(returnToRoleSelection().screen, "entry");
assert.equal(returnToRoleSelection().engine, null);
assert.equal(resolveDemoExitPath("/parents"), "/parents");

const sitterStart = chooseSitterRole(createInteractiveDemoModel());
assert.equal(readSitterActivationWindowOpen(sitterStart.engine!), false);
const incoming = planDemoBeat(sitterStart.engine, DEMO_PACE_MARKS_FRESH);
assert.equal(incoming.kind, "hold");
assert.equal(incoming.kind === "hold" ? incoming.holdMs : 0, DEMO_PACE_MS.incomingRequest);
assert.equal(incoming.kind === "hold" ? incoming.notice : "", "התקבלה בקשה חדשה מההורה.");
assert.equal(planDemoBeat(sitterStart.engine, { ...DEMO_PACE_MARKS_FRESH, incomingSeen: true }).kind, "wait");
assert.equal(DEMO_PACE_MS.arrival, 5000);
assert.equal(DEMO_PACE_MS.arrivalConfirmation, 4000);
assert.equal(DEMO_PACE_MS.timerActivation, 3000);
assert.equal(DEMO_PACE_MS.shiftAcceleration, 5000);
assert.equal(DEMO_PACE_MS.completionRequest, 5000);
assert.equal(DEMO_PACE_MS.completionConfirmation, 4000);
assert.equal(DEMO_PACE_MS.rating, 4000);
assert.equal(DEMO_PACE_MS.paymentReported, 4000);
assert.equal(DEMO_PACE_MS.paymentReceipt, 4000);
assert.equal(DEMO_PACE_MS.finalRating, 4000);
const blockedAcceptRole = confirmParentArrival(sitterStart);
assert.equal(blockedAcceptRole.engine?.booking?.status, "pending");
assert.ok(blockedAcceptRole.formError);

const sitterRun = runUntilPaid(sitterStart, (current) => {
  const booking = current.engine?.booking;
  const state = current.engine;
  if (!booking || !state) return null;
  if (booking.status === "pending") return acceptIncomingBooking(current);
  if (booking.status === "approved") {
    assert.equal(readSitterActivationWindowOpen(state), true);
    return markDemoArrival(current);
  }
  if (booking.status === "parent_started") {
    assert.ok(state.clock.nowMs >= booking.endMs);
    return requestDemoShiftEnd(current);
  }
  if (booking.paymentStatus === "awaiting_sitter_confirmation") return confirmDemoPaymentReceipt(current);
  if (booking.paymentStatus === "awaiting_sitter_rating") return submitSitterFamilyRating(current, 3);
  return null;
});

assert.deepEqual(sitterRun.steps, [
  "pending:unpaid:-:-:sitter",
  "approved:unpaid:-:-:sitter",
  "parent_started:unpaid:-:-:sitter",
  "completed:awaiting_sitter_confirmation:5:-:sitter",
  "completed:awaiting_sitter_rating:5:-:sitter"
]);
const sitterBooking = sitterRun.model.engine?.booking;
assert.equal(sitterBooking?.sitterId, "demo-sitter-01");
assert.equal(sitterBooking?.paymentStatus, "paid");
assert.equal(sitterBooking?.parentRating, 5);
assert.equal(sitterBooking?.sitterRating, 3);
assert.equal(sitterRun.model.screen, "complete");
const sitterProfile = findDemoSitter("demo-sitter-01");
assert.ok(sitterProfile);
const sitterShown = displayedSitterRating(sitterProfile, sitterBooking ?? null);
assert.equal(sitterShown.reviewCount, sitterProfile.reviewCount + 1);
assert.equal(fictionalElapsedSeconds(sitterRun.model.engine!), 7800);
assert.equal(
  fictionalShiftAmountNis(sitterRun.model.engine!),
  Math.round(sitterProfile.hourlyRateNis * (7800 / 3600) * 100) / 100
);

assert.deepEqual(
  DEMO_SITTERS.map((sitter) => ({ id: sitter.id, rating: sitter.rating, reviewCount: sitter.reviewCount })),
  fixtureRatings
);

const chrome = `${read("components/demo/demo-shell-chrome.tsx")}\n${read("components/demo/demo-control-bar.tsx")}`;
const app = read("components/demo/interactive-demo-app.tsx");
const role = read("components/demo/demo-role-screen.tsx");
const stage = read("components/demo/demo-shift-stage.tsx");
assert.match(chrome, /מצב הדגמה/);
assert.match(chrome, /demo-bottom-nav/);
assert.match(chrome, /demo-header-menu/);
assert.match(chrome, /demo-menu-roles/);
assert.match(chrome, /↩ חזרה לבחירת תפקיד/);
assert.doesNotMatch(chrome, /next\/link|href=/);
assert.doesNotMatch(app, /supabase|localStorage|sessionStorage|\bfetch\s*\(/i);
assert.match(app, /resolveDemoExitPath/);
assert.match(role, /onChooseSitter/);
assert.doesNotMatch(role, /בקרוב/);
assert.match(stage, /demo-sitter-accept/);
assert.match(stage, /demo-confirm-arrival/);
assert.match(stage, /DemoCompletionMessage/);
assert.doesNotMatch(stage, /demo-updated-rating|דירוג מעודכן|SessionFinalSummary/);
assert.match(read("components/demo/demo-guide-bubble.tsx"), /z-30/);
assert.match(read("components/demo/demo-completion-message.tsx"), /חייכנית עם דאבל אגודל למעלה\.png/);
assert.match(read("components/demo/demo-completion-message.tsx"), /DEMO_COMPLETION_TITLE/);
assert.match(read("components/demo/demo-sitter-lifecycle.tsx"), /DemoCompletionMessage/);
assert.match(read("components/demo/demo-sitter-lifecycle.tsx"), /complete \? null : <SitterHomeCard/);
assert.match(stage, /DemoCompletionActions/);
assert.match(read("components/demo/demo-completion-actions.tsx"), /demo-open-feedback/);
assert.match(read("lib/demo/shell/parent-flow.ts"), /כל הכבוד/);
assert.doesNotMatch(read("components/demo/demo-parent-experience.tsx"), /DEMO_NEXT_PHASE_NOTE/);

console.log("interactive demo lifecycle checks passed");
