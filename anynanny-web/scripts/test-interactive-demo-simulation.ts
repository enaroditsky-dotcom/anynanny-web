import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEMO_CONTROLLED_SITTER_ID,
  DEMO_PARENT,
  DEMO_SHIFT_END_MS,
  DEMO_SHIFT_START_MS,
  DEMO_SITTERS,
  DEMO_SITTER_IDS,
  INTERACTIVE_DEMO_ROUTE,
  SHIFT_ACTIVATION_LEAD_MS,
  WAITING_FOR_SITTER_ARRIVAL_LEAD_MS,
  advanceDemoClock,
  canonicalSearchInput,
  commitScriptedJob,
  createDemoSimulation,
  deriveDemoPhase,
  dispatchDemo,
  flushDueScripted,
  flushNextScripted,
  listDemoSearchResults,
  pauseDemo,
  readDemoElapsedMs,
  readParentArrivalWindowOpen,
  readSitterActivationWindowOpen,
  reduceDemo,
  restartDemo,
  resumeDemo,
  seekDemoClock,
  type DemoResult,
  type DemoState
} from "../lib/demo/simulation";
import {
  isNowWithinShiftActivationWindow,
  isNowWithinWaitingForSitterArrivalWindow
} from "../lib/bookings/booking-shift-ui";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATUSES = ["pending", "approved", "sitter_started", "parent_started", "sitter_ended", "completed"] as const;
const PARENT_OPEN = DEMO_SHIFT_START_MS - WAITING_FOR_SITTER_ARRIVAL_LEAD_MS;
const ACTIVATION_OPEN = DEMO_SHIFT_START_MS - SHIFT_ACTIVATION_LEAD_MS;
const FIFTEEN_MINUTES = 15 * 60 * 1000;

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function must(result: DemoResult, label: string): DemoState {
  assert.equal(result.ok, true, `${label}: ${result.ok ? "" : result.reason}`);
  if (!result.ok) throw new Error(label);
  return result.state;
}

function noteStatus(statuses: string[], state: DemoState): void {
  const status = state.booking?.status;
  if (status && statuses[statuses.length - 1] !== status) statuses.push(status);
}

function completeParent(sitterId: string): DemoState {
  const statuses: string[] = [];
  let state = createDemoSimulation("parent_active", { authenticatedRole: "sitter" });
  assert.equal(state.humanRole, "parent", sitterId);
  assert.equal(state.scenario, "parent_active", sitterId);
  assert.equal(deriveDemoPhase(state), "dashboard", sitterId);

  state = must(
    dispatchDemo(state, { type: "search", input: canonicalSearchInput("אילת") }),
    `${sitterId} search`
  );
  assert.deepEqual(state.searchResultIds, [...DEMO_SITTER_IDS]);
  state = must(dispatchDemo(state, { type: "select_sitter", sitterId }), `${sitterId} select`);
  state = must(dispatchDemo(state, { type: "send_booking_request" }), `${sitterId} request`);
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "pending");
  assert.equal(state.booking?.paymentStatus, "unpaid");
  assert.equal(state.booking?.sitterId, sitterId);
  const other = DEMO_SITTER_IDS.find((id) => id !== sitterId);
  assert.ok(other);
  const locked = dispatchDemo(state, { type: "select_sitter", sitterId: other ?? "" });
  assert.equal(locked.ok, false);
  assert.equal(locked.reason, "sitter_locked");
  assert.equal(state.booking?.sitterId, sitterId);

  state = must(flushDueScripted(state), `${sitterId} accept`);
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "approved");

  state = must(seekDemoClock(state, PARENT_OPEN - 1), `${sitterId} before arrival`);
  assert.equal(readParentArrivalWindowOpen(state), false);
  assert.equal(readSitterActivationWindowOpen(state), false);
  const tooEarly = reduceDemo(state, { type: "mark_sitter_arrived" }, "scripted");
  assert.equal(tooEarly.ok, false);
  assert.equal(tooEarly.reason, "activation_window_closed");
  assert.equal(state.booking?.status, "approved");

  state = must(seekDemoClock(state, PARENT_OPEN), `${sitterId} arrival window`);
  assert.equal(readParentArrivalWindowOpen(state), true);
  assert.equal(readSitterActivationWindowOpen(state), false);
  assert.equal(state.events.some((item) => item.type === "arrival_window_opened"), true);
  state = must(flushDueScripted(state), `${sitterId} not yet arrived`);
  assert.equal(state.booking?.status, "approved");

  state = must(seekDemoClock(state, ACTIVATION_OPEN), `${sitterId} activation`);
  assert.equal(readSitterActivationWindowOpen(state), true);
  assert.equal(readDemoElapsedMs(state), 0);
  state = must(flushDueScripted(state), `${sitterId} arrived`);
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "sitter_started");
  assert.equal(readDemoElapsedMs(state), 0);

  const scriptedConfirm = reduceDemo(state, { type: "confirm_arrival" }, "scripted");
  assert.equal(scriptedConfirm.ok, false);
  assert.equal(scriptedConfirm.reason, "human_action_required");
  state = must(seekDemoClock(state, ACTIVATION_OPEN + FIFTEEN_MINUTES), `${sitterId} pre-timer seek`);
  assert.equal(readDemoElapsedMs(state), 0, "timer stays at 0 before parent confirmation");

  state = must(dispatchDemo(state, { type: "confirm_arrival" }), `${sitterId} confirm arrival`);
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "parent_started");
  assert.equal(state.booking?.timerStartedAtMs, state.clock.nowMs);
  assert.equal(readDemoElapsedMs(state), 0);
  state = must(seekDemoClock(state, state.clock.nowMs + FIFTEEN_MINUTES), `${sitterId} timer`);
  assert.equal(readDemoElapsedMs(state), FIFTEEN_MINUTES);

  state = must(seekDemoClock(state, DEMO_SHIFT_END_MS), `${sitterId} shift end`);
  const liveElapsed = readDemoElapsedMs(state);
  assert.ok(liveElapsed > FIFTEEN_MINUTES);
  state = must(flushDueScripted(state), `${sitterId} sitter end`);
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "sitter_ended");
  assert.equal(readDemoElapsedMs(state), liveElapsed);
  state = must(seekDemoClock(state, DEMO_SHIFT_END_MS + 60_000), `${sitterId} frozen timer`);
  assert.equal(readDemoElapsedMs(state), liveElapsed);

  state = must(dispatchDemo(state, { type: "confirm_shift_end" }), `${sitterId} parent end`);
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "completed");
  assert.equal(state.booking?.paymentStatus, "unpaid");
  assert.equal(state.booking?.parentRating, null);
  assert.equal(state.simulationCompleted, false);
  assert.equal(deriveDemoPhase(state), "awaiting_parent_rating");

  const earlyPay = dispatchDemo(state, { type: "report_cash_payment" });
  assert.equal(earlyPay.ok, false);
  assert.equal(earlyPay.reason, "parent_rating_required");
  const missingStars = dispatchDemo(state, { type: "submit_parent_rating", stars: 0 });
  assert.equal(missingStars.ok, false);
  assert.equal(missingStars.reason, "rating_required");
  state = must(dispatchDemo(state, { type: "submit_parent_rating", stars: 4 }), `${sitterId} parent rating`);
  assert.equal(state.booking?.parentRating, 4);
  assert.equal(state.booking?.paymentStatus, "unpaid");

  state = must(dispatchDemo(state, { type: "report_cash_payment" }), `${sitterId} cash`);
  assert.equal(state.booking?.paymentStatus, "awaiting_sitter_confirmation");
  assert.equal(state.booking?.paymentMethod, "cash");
  state = must(flushNextScripted(state), `${sitterId} receipt`);
  assert.equal(state.booking?.paymentStatus, "awaiting_sitter_rating");
  assert.equal(state.booking?.sitterRating, null);
  const paidTooSoon = reduceDemo(state, { type: "mark_paid" }, "scripted");
  assert.equal(paidTooSoon.ok, false);
  assert.equal(paidTooSoon.reason, "sitter_rating_required");
  state = must(flushNextScripted(state), `${sitterId} sitter rating`);
  assert.equal(state.booking?.sitterRating, 5);
  assert.equal(state.booking?.paymentStatus, "awaiting_sitter_rating");
  assert.equal(state.simulationCompleted, false);
  const humanPaid = dispatchDemo(state, { type: "mark_paid" });
  assert.equal(humanPaid.ok, false);
  assert.equal(humanPaid.reason, "engine_only");
  state = must(flushNextScripted(state), `${sitterId} paid`);
  assert.equal(state.booking?.paymentStatus, "paid");
  assert.equal(state.simulationCompleted, true);
  assert.equal(state.booking?.sitterId, sitterId);
  assert.deepEqual(statuses, [...STATUSES]);
  const ratingEvent = state.events.findIndex((item) => item.type === "babysitter_rating_submitted");
  const completedEvent = state.events.findIndex((item) => item.type === "simulation_completed");
  assert.ok(ratingEvent >= 0 && completedEvent > ratingEvent);
  return state;
}

function completeSitter(): DemoState {
  const statuses: string[] = [];
  let state = createDemoSimulation("sitter_active", { authenticatedRole: "parent" });
  assert.equal(state.humanRole, "sitter");
  assert.equal(state.scenario, "sitter_active");
  assert.equal(deriveDemoPhase(state), "pending");
  assert.equal(state.booking?.status, "pending");
  assert.equal(state.booking?.sitterId, DEMO_CONTROLLED_SITTER_ID);
  assert.equal(state.selectedSitterId, DEMO_CONTROLLED_SITTER_ID);
  assert.equal(state.parent.id, DEMO_PARENT.id);
  assert.equal(state.events.some((item) => item.type === "incoming_request_received"), true);
  noteStatus(statuses, state);

  const scriptedAccept = reduceDemo(state, { type: "accept_booking" }, "scripted");
  assert.equal(scriptedAccept.ok, false);
  assert.equal(scriptedAccept.reason, "human_action_required");
  const parentSearch = dispatchDemo(state, {
    type: "search",
    input: canonicalSearchInput("חיפה")
  });
  assert.equal(parentSearch.ok, false);
  assert.equal(parentSearch.reason, "wrong_role");

  state = must(dispatchDemo(state, { type: "accept_booking" }), "sitter accept");
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "approved");
  assert.equal(state.scriptQueue.length, 0);

  state = must(seekDemoClock(state, PARENT_OPEN), "sitter arrival window");
  assert.equal(readParentArrivalWindowOpen(state), true);
  assert.equal(readSitterActivationWindowOpen(state), false);
  const earlyArrival = dispatchDemo(state, { type: "mark_sitter_arrived" });
  assert.equal(earlyArrival.ok, false);
  assert.equal(earlyArrival.reason, "activation_window_closed");

  state = must(seekDemoClock(state, ACTIVATION_OPEN), "sitter activation");
  state = must(dispatchDemo(state, { type: "mark_sitter_arrived" }), "sitter arrived");
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "sitter_started");
  assert.equal(readDemoElapsedMs(state), 0);
  state = must(seekDemoClock(state, state.clock.nowMs + FIFTEEN_MINUTES), "before scripted parent");
  assert.equal(readDemoElapsedMs(state), 0);
  state = must(flushDueScripted(state), "scripted parent confirm");
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "parent_started");
  assert.equal(readDemoElapsedMs(state), 0);
  state = must(seekDemoClock(state, DEMO_SHIFT_END_MS), "sitter shift elapsed");
  assert.ok(readDemoElapsedMs(state) > 0);
  state = must(dispatchDemo(state, { type: "request_shift_end" }), "sitter end");
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "sitter_ended");
  state = must(flushDueScripted(state), "scripted parent settlement");
  noteStatus(statuses, state);
  assert.equal(state.booking?.status, "completed");
  assert.equal(state.booking?.parentRating, 5);
  assert.equal(state.booking?.paymentStatus, "awaiting_sitter_confirmation");
  assert.equal(state.booking?.paymentMethod, "cash");
  assert.equal(state.booking?.sitterRating, null);
  assert.equal(state.simulationCompleted, false);

  const paidTooSoon = reduceDemo(state, { type: "mark_paid" }, "scripted");
  assert.equal(paidTooSoon.ok, false);
  assert.equal(paidTooSoon.reason, "sitter_rating_required");
  state = must(dispatchDemo(state, { type: "confirm_payment_receipt" }), "sitter confirms cash");
  assert.equal(state.booking?.paymentStatus, "awaiting_sitter_rating");
  assert.notEqual(state.booking?.paymentStatus, "paid");
  const missingStars = dispatchDemo(state, { type: "submit_sitter_rating", stars: 0 });
  assert.equal(missingStars.ok, false);
  assert.equal(missingStars.reason, "rating_required");
  state = must(dispatchDemo(state, { type: "submit_sitter_rating", stars: 3 }), "sitter rating");
  assert.equal(state.booking?.sitterRating, 3);
  assert.equal(state.booking?.paymentStatus, "awaiting_sitter_rating");
  state = must(flushNextScripted(state), "mark paid");
  assert.equal(state.booking?.paymentStatus, "paid");
  assert.equal(state.simulationCompleted, true);
  assert.equal(state.booking?.sitterId, DEMO_CONTROLLED_SITTER_ID);
  assert.deepEqual(statuses, [...STATUSES]);
  return state;
}

const shiftWindow = {
  start_time: new Date(DEMO_SHIFT_START_MS).toISOString(),
  end_time: new Date(DEMO_SHIFT_END_MS).toISOString()
};
assert.equal(WAITING_FOR_SITTER_ARRIVAL_LEAD_MS, 30 * 60 * 1000);
assert.equal(SHIFT_ACTIVATION_LEAD_MS, 10 * 60 * 1000);
assert.equal(isNowWithinWaitingForSitterArrivalWindow(shiftWindow, PARENT_OPEN - 1), false);
assert.equal(isNowWithinWaitingForSitterArrivalWindow(shiftWindow, PARENT_OPEN), true);
assert.equal(isNowWithinShiftActivationWindow(shiftWindow, PARENT_OPEN), false);
assert.equal(isNowWithinShiftActivationWindow(shiftWindow, ACTIVATION_OPEN - 1), false);
assert.equal(isNowWithinShiftActivationWindow(shiftWindow, ACTIVATION_OPEN), true);

assert.equal(DEMO_SITTERS.length, 10);
assert.equal(new Set(DEMO_SITTER_IDS).size, 10);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
for (const sitter of DEMO_SITTERS) {
  assert.equal(sitter.age >= 21, true, sitter.id);
  assert.equal(sitter.id.startsWith("demo-sitter-"), true, sitter.id);
  assert.equal(uuid.test(sitter.id), false, sitter.id);
  assert.equal(sitter.firstName.trim().length > 0, true);
  assert.equal(sitter.lastName.trim().length > 0, true);
}
assert.equal(DEMO_PARENT.age >= 21, true);
assert.equal(uuid.test(DEMO_PARENT.id), false);
assert.equal(INTERACTIVE_DEMO_ROUTE, "/interactive-demo");

const cityA = createDemoSimulation("parent_active");
const searchedA = must(
  dispatchDemo(cityA, {
    type: "search",
    input: canonicalSearchInput("אילת", {
      minRating: 5,
      maxHourlyRateNis: 1,
      verifiedOnly: true,
      favoritesOnly: true,
      minExperienceYears: 40
    })
  }),
  "city a"
);
const searchedB = must(
  dispatchDemo(createDemoSimulation("parent_active"), {
    type: "search",
    input: canonicalSearchInput("חיפה")
  }),
  "city b"
);
assert.deepEqual(searchedA.searchResultIds, [...DEMO_SITTER_IDS]);
assert.deepEqual(searchedB.searchResultIds, searchedA.searchResultIds);
assert.deepEqual(
  listDemoSearchResults(searchedA).map((sitter) => sitter.id),
  [...DEMO_SITTER_IDS]
);

const missingCity = dispatchDemo(createDemoSimulation("parent_active"), {
  type: "search",
  input: { ...canonicalSearchInput("אילת"), selectedCity: "  " }
});
assert.equal(missingCity.ok, false);
assert.equal(missingCity.reason, "search_invalid");
assert.equal(missingCity.message, "יש למלא עיר, תאריך ושעות כדי לחפש בייביסיטר פנויה.");
assert.equal(missingCity.state.searchResultIds, null);

const missingShift = dispatchDemo(createDemoSimulation("parent_active"), {
  type: "search",
  input: { ...canonicalSearchInput("חיפה"), searchStartHour: "", searchStartMinute: "" }
});
assert.equal(missingShift.ok, false);
assert.equal(missingShift.message, "יש למלא תאריך ושעות כדי לחפש בייביסיטר פנויה.");

const pastShift = dispatchDemo(createDemoSimulation("parent_active"), {
  type: "search",
  input: {
    ...canonicalSearchInput("חיפה"),
    searchDate: "2020-01-01",
    searchEndDate: "2020-01-01"
  }
});
assert.equal(pastShift.ok, false);
assert.equal(pastShift.message, "לא ניתן לבקש משמרת בעבר");

const fresh = createDemoSimulation("parent_active");
const humanAccept = dispatchDemo(fresh, { type: "accept_booking" });
assert.equal(humanAccept.ok, false);
assert.equal(humanAccept.reason, "wrong_role");
const noSitter = dispatchDemo(fresh, { type: "send_booking_request" });
assert.equal(noSitter.ok, false);
assert.equal(noSitter.reason, "sitter_required");
const confirmTooSoon = dispatchDemo(fresh, { type: "confirm_arrival" });
assert.equal(confirmTooSoon.ok, false);
assert.equal(confirmTooSoon.reason, "invalid_status");

const realNow = Date.now;
const fetchCalls: string[] = [];
const storageWrites: string[] = [];
Date.now = () => {
  throw new Error("wall clock");
};
const originalFetch = globalThis.fetch;
globalThis.fetch = ((...args: unknown[]) => {
  fetchCalls.push(String(args[0]));
  throw new Error("network");
}) as typeof fetch;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: () => null,
    setItem: (key: string) => {
      storageWrites.push(key);
    },
    removeItem: (key: string) => {
      storageWrites.push(key);
    },
    clear: () => {
      storageWrites.push("clear");
    },
    key: () => null,
    length: 0
  }
});

let parentFinal: DemoState | null = null;
let sitterFinal: DemoState | null = null;
try {
  const completed: DemoState[] = [];
  for (const sitterId of DEMO_SITTER_IDS) {
    completed.push(completeParent(sitterId));
  }
  assert.equal(completed.length, 10);
  assert.deepEqual(
    completed.map((state) => state.booking?.sitterId),
    [...DEMO_SITTER_IDS]
  );
  parentFinal = completed[0] ?? null;
  sitterFinal = completeSitter();
} finally {
  Date.now = realNow;
  globalThis.fetch = originalFetch;
}

assert.equal(fetchCalls.length, 0);
assert.deepEqual(storageWrites, []);
assert.ok(parentFinal);
assert.ok(sitterFinal);
assert.deepEqual(
  parentFinal.events.map((item) => item.type).filter((type, index, all) => all.indexOf(type) === index),
  [
    "search_completed",
    "booking_request_sent",
    "incoming_request_received",
    "booking_accepted",
    "arrival_window_opened",
    "babysitter_arrived",
    "arrival_confirmed",
    "shift_started",
    "shift_ended",
    "end_confirmed",
    "parent_rating_submitted",
    "fictional_payment_reported",
    "payment_receipt_confirmed",
    "babysitter_rating_submitted",
    "simulation_completed"
  ]
);

let paused = createDemoSimulation("parent_active");
paused = must(dispatchDemo(paused, { type: "search", input: canonicalSearchInput("נתניה") }), "pause search");
paused = must(dispatchDemo(paused, { type: "select_sitter", sitterId: DEMO_CONTROLLED_SITTER_ID }), "pause select");
paused = pauseDemo(paused);
paused = must(dispatchDemo(paused, { type: "send_booking_request" }), "pause request");
assert.equal(paused.booking?.status, "pending");
assert.equal(paused.scriptQueue.length, 1);
assert.equal(paused.scriptQueue[0]?.action.type, "accept_booking");
const frozenAt = paused.clock.nowMs;
const blockedAdvance = advanceDemoClock(paused, 60_000);
assert.equal(blockedAdvance.ok, false);
assert.equal(blockedAdvance.reason, "paused");
assert.equal(blockedAdvance.state.clock.nowMs, frozenAt);
assert.equal(blockedAdvance.state.booking?.status, "pending");
const blockedSeek = seekDemoClock(paused, PARENT_OPEN);
assert.equal(blockedSeek.ok, false);
const blockedFlush = flushDueScripted(paused);
assert.equal(blockedFlush.ok, false);
assert.equal(blockedFlush.state.booking?.status, "pending");
const resumed = must(resumeDemo(paused), "resume");
assert.equal(resumed.clock.paused, false);
assert.equal(resumed.clock.nowMs, frozenAt);
assert.equal(resumed.booking?.status, "approved");

const queued = paused.scriptQueue[0];
assert.ok(queued);
const restarted = restartDemo(paused);
assert.equal(restarted.generation, paused.generation + 1);
assert.equal(restarted.booking, null);
assert.equal(restarted.selectedSitterId, null);
assert.equal(restarted.searchResultIds, null);
assert.deepEqual(restarted.events, []);
assert.deepEqual(restarted.scriptQueue, []);
assert.equal(restarted.clock.paused, false);
assert.equal(restarted.clock.nowMs, createDemoSimulation("parent_active").clock.nowMs);
const leaked = commitScriptedJob(restarted, queued);
assert.equal(leaked.ok, false);
assert.equal(leaked.reason, "stale_scripted_action");
assert.equal(leaked.state.booking, null);

let sitterProgress = createDemoSimulation("sitter_active");
sitterProgress = must(dispatchDemo(sitterProgress, { type: "accept_booking" }), "restart accept");
sitterProgress = must(seekDemoClock(sitterProgress, ACTIVATION_OPEN), "restart seek");
sitterProgress = must(dispatchDemo(sitterProgress, { type: "mark_sitter_arrived" }), "restart arrive");
const staleArrivalFollowUp = sitterProgress.scriptQueue[0];
assert.equal(staleArrivalFollowUp?.action.type, "confirm_arrival");
const sitterRestarted = restartDemo(sitterProgress);
assert.equal(sitterRestarted.booking?.status, "pending");
assert.equal(sitterRestarted.booking?.sitterId, DEMO_CONTROLLED_SITTER_ID);
assert.deepEqual(sitterRestarted.scriptQueue, []);
assert.equal(sitterRestarted.simulationCompleted, false);
assert.ok(staleArrivalFollowUp);
const leakedFollowUp = commitScriptedJob(sitterRestarted, staleArrivalFollowUp);
assert.equal(leakedFollowUp.ok, false);
assert.equal(leakedFollowUp.reason, "stale_scripted_action");
assert.equal(leakedFollowUp.state.booking?.status, "pending");

const demoDir = resolve(root, "lib/demo/simulation");
const demoSources = readdirSync(demoDir)
  .filter((name) => name.endsWith(".ts"))
  .map((name) => readFileSync(resolve(demoDir, name), "utf8"));
const demoSource = demoSources.join("\n");
assert.equal(demoSource.includes("from \"react\""), false);
assert.equal(demoSource.includes("from \"next"), false);
for (const source of demoSources) {
  assert.equal(/\blocalStorage\b/.test(source), false);
  assert.equal(/\bsessionStorage\b/.test(source), false);
  assert.equal(/\bfetch\s*\(/.test(source), false);
  assert.equal(/supabase/i.test(source), false);
  assert.equal(/Date\.now\s*\(/.test(source), false);
  assert.equal(/process\.env/.test(source), false);
  assert.equal(/anynanny_[a-z0-9_]+/i.test(source), false);
  assert.equal(/XMLHttpRequest/.test(source), false);
  assert.equal(/\bWebSocket\b/.test(source), false);
}

function resolveTs(base: string): string {
  const candidates = [base, `${base}.ts`, `${base}.tsx`, resolve(base, "index.ts")];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`Unresolved import: ${base}`);
}

const seen = new Set<string>();
const external: string[] = [];
function walkImports(file: string): void {
  const normalized = resolve(file);
  if (seen.has(normalized)) return;
  seen.add(normalized);
  const text = readFileSync(normalized, "utf8");
  for (const match of text.matchAll(/from\s*["']([^"']+)["']/g)) {
    const spec = match[1] ?? "";
    if (spec.startsWith(".")) walkImports(resolveTs(resolve(dirname(normalized), spec)));
    else if (spec.startsWith("@/")) walkImports(resolveTs(resolve(root, spec.slice(2))));
    else external.push(`${normalized} -> ${spec}`);
  }
  for (const match of text.matchAll(/import\s*\(\s*["']([^"']+)["']\s*\)/g)) {
    external.push(`${normalized} -> ${match[1]}`);
  }
}
for (const name of readdirSync(demoDir)) {
  if (name.endsWith(".ts")) walkImports(resolve(demoDir, name));
}
assert.deepEqual(external, []);
for (const file of seen) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(/from\s*["']([^"']+)["']/g)) {
    const spec = match[1] ?? "";
    assert.equal(/supabase|stripe|firebase|web-push|nodemailer/i.test(spec), false, `${file} ${spec}`);
    assert.equal(spec.includes("lib/notifications"), false, spec);
    assert.equal(spec.includes("lib/push"), false, spec);
    assert.equal(spec.includes("lib/auth"), false, spec);
    assert.equal(spec.includes("lib/billing"), false, spec);
    assert.equal(spec.includes("lib/ratings"), false, spec);
    assert.equal(spec.includes("lib/session"), false, spec);
    assert.equal(spec.includes("create-booking"), false, spec);
    assert.equal(spec.includes("create-shift-request"), false, spec);
  }
}

function collectSources(dir: string, acc: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".git") continue;
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      if (full === demoDir) continue;
      collectSources(full, acc);
      continue;
    }
    if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) acc.push(full);
  }
}
function isInteractiveDemoShell(file: string): boolean {
  const rel = relative(root, file).split("\\").join("/");
  return (
    rel.startsWith("lib/demo/") ||
    rel.startsWith("app/interactive-demo/") ||
    rel.startsWith("components/demo/") ||
    rel === "scripts/test-interactive-demo-shell.ts" ||
    rel === "scripts/test-interactive-demo-lifecycle.ts"
  );
}

const allowedDemoImports: Record<string, readonly string[]> = {
  "middleware.ts": ["@/lib/demo/shell-path"],
  "app/layout.tsx": ["@/lib/demo/shell-path"],
  "components/marketing/marketing-sidebar.tsx": ["@/lib/demo/shell/entry-link"],
  "lib/marketing/site-nav.ts": ["@/lib/demo/shell/entry-link"],
  "lib/navigation/app-side-drawer-destinations.ts": ["@/lib/demo/shell/entry-link"],
  "app/api/demo/feedback/route.ts": ["@/lib/demo/feedback/http", "@/lib/demo/feedback/supabase-writer"]
};

const productionSources: string[] = [];
collectSources(root, productionSources);
const testPath = resolve(root, "scripts/test-interactive-demo-simulation.ts");
for (const file of productionSources) {
  if (file === testPath || isInteractiveDemoShell(file)) continue;
  const text = readFileSync(file, "utf8");
  assert.equal(text.includes("lib/demo/simulation"), false, file);
  const rel = relative(root, file).split("\\").join("/");
  const imports = [...text.matchAll(/from\s+["'](@\/lib\/demo\/[^"']+)["']/g)].map((match) => match[1] ?? "");
  const allowed = allowedDemoImports[rel] ?? [];
  assert.deepEqual(imports.sort(), [...allowed].sort(), rel);
}
for (const writer of [
  "lib/bookings/create-booking.ts",
  "lib/bookings/sitter-pending-bookings.ts",
  "lib/bookings/sitter-start-shift.ts",
  "lib/bookings/parent-approve-sitter-start.ts",
  "lib/bookings/sitter-request-end-booking.ts",
  "lib/bookings/parent-confirm-end-booking.ts",
  "lib/ratings/submit-session-rating.ts",
  "lib/billing/session-actions.ts"
]) {
  assert.equal(read(writer).includes("lib/demo"), false, writer);
}
assert.match(read("app/api/demo/feedback/route.ts"), /export async function POST/);
assert.doesNotMatch(read("app/api/demo/feedback/route.ts"), /getUser\(|lib\/ratings|lib\/billing|lib\/bookings/);
assert.equal(read("middleware.ts").includes("lib/demo/simulation"), false);
assert.match(read("middleware.ts"), /isInteractiveDemoPath/);

const reducers = demoSource.match(/function reduce[A-Za-z0-9]*/g) ?? [];
assert.deepEqual(reducers, ["function reduceDemo"]);
assert.match(read("lib/demo/simulation/engine.ts"), /reduceDemo\(/);
assert.equal(parentFinal.booking?.status, sitterFinal.booking?.status);
assert.equal(parentFinal.booking?.paymentStatus, sitterFinal.booking?.paymentStatus);

console.log("interactive demo simulation checks passed");
