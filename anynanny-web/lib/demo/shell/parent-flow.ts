import {
  createDemoSimulation,
  deriveDemoPhase,
  dispatchDemo,
  listDemoSearchResults,
  pauseDemo,
  restartDemo,
  unpauseDemo
} from "../simulation";
import type { DemoAction } from "../simulation/types";
import { validateDemoSearch } from "../simulation/fixtures";
import type { DemoSitter, DemoState } from "../simulation/types";
import {
  defaultIsraelSearchFields,
  demoSearchInputFromIsrael,
  type DemoIsraelSearchFields
} from "./search-clock";

export const DEMO_STATUS_REQUEST_SENT = "בקשת המשמרת נשלחה";
export const DEMO_STATUS_REQUEST_RECEIVED = "הבייביסיטרית קיבלה את הבקשה";
export const DEMO_STATUS_SHIFT_APPROVED = "המשמרת אושרה";
export const DEMO_COMPLETION_TITLE = "כל הכבוד! 🎉";
export const DEMO_COMPLETION_BODY = "השלמתם בהצלחה את ההדגמה של AnyNanny.";
export const DEMO_COMPLETION_INVITE = "עכשיו נשמח לשמוע מה חשבתם על החוויה.";
export const DEMO_COMPLETION_FINISH = "סיום";

export type DemoScreen = "entry" | "dashboard" | "search" | "results" | "profile" | "booking" | "complete";

export type InteractiveDemoModel = {
  screen: DemoScreen;
  engine: DemoState | null;
  form: DemoIsraelSearchFields;
  formError: string | null;
  mobileNotice: string | null;
};

const MISSING_CRITERIA_MESSAGE = "יש למלא עיר, תאריך ושעות כדי לחפש בייביסיטר פנויה.";

export function createInteractiveDemoModel(): InteractiveDemoModel {
  return {
    screen: "entry",
    engine: null,
    form: defaultIsraelSearchFields(),
    formError: null,
    mobileNotice: null
  };
}

export function chooseParentRole(model: InteractiveDemoModel): InteractiveDemoModel {
  void model;
  return {
    screen: "dashboard",
    engine: createDemoSimulation("parent_active", { authenticatedRole: "sitter" }),
    form: defaultIsraelSearchFields(),
    formError: null,
    mobileNotice: null
  };
}

export function chooseSitterRole(model: InteractiveDemoModel): InteractiveDemoModel {
  void model;
  return {
    screen: "dashboard",
    engine: createDemoSimulation("sitter_active", { authenticatedRole: "parent" }),
    form: defaultIsraelSearchFields(),
    formError: null,
    mobileNotice: "התקבלה בקשה חדשה מההורה."
  };
}

export function returnToRoleSelection(): InteractiveDemoModel {
  return createInteractiveDemoModel();
}

export function tryOtherRole(model: InteractiveDemoModel): InteractiveDemoModel {
  if (model.engine?.humanRole === "sitter") return chooseParentRole(model);
  return chooseSitterRole(model);
}

export function goToDashboard(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine) return model;
  return { ...model, screen: "dashboard" };
}

export function goToSearch(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine || model.engine.booking) return model;
  return { ...model, screen: "search", formError: null };
}

export function updateSearchForm(
  model: InteractiveDemoModel,
  patch: Partial<DemoIsraelSearchFields>
): InteractiveDemoModel {
  return { ...model, form: { ...model.form, ...patch }, formError: null };
}

export function submitParentSearch(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine) return model;
  const input = demoSearchInputFromIsrael(model.form);
  if (!input) return { ...model, formError: MISSING_CRITERIA_MESSAGE };
  const validated = validateDemoSearch(input, model.engine.clock.nowMs);
  if (!validated.ok) return { ...model, formError: validated.message };
  const result = dispatchDemo(model.engine, { type: "search", input });
  if (!result.ok) return { ...model, formError: result.message ?? MISSING_CRITERIA_MESSAGE };
  return { ...model, engine: result.state, screen: "results", formError: null };
}

export function openSitterProfile(model: InteractiveDemoModel, sitterId: string): InteractiveDemoModel {
  if (!model.engine) return model;
  const result = dispatchDemo(model.engine, { type: "select_sitter", sitterId });
  if (!result.ok) return model;
  return { ...model, engine: result.state, screen: "profile", formError: null };
}

export function sendBookingRequest(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine) return model;
  const sent = dispatchDemo(model.engine, { type: "send_booking_request" });
  if (!sent.ok) return { ...model, formError: sent.message ?? sent.reason };
  return {
    ...model,
    engine: sent.state,
    screen: "dashboard",
    formError: null,
    mobileNotice: "הבייביסיטרית קיבלה את הבקשה שלך."
  };
}

export function confirmParentArrival(model: InteractiveDemoModel): InteractiveDemoModel {
  return humanStep(model, { type: "confirm_arrival" }, "אישרת את ההגעה.");
}

export function confirmParentShiftEnd(model: InteractiveDemoModel): InteractiveDemoModel {
  return humanStep(model, { type: "confirm_shift_end" }, "אישרת את סיום המשמרת.");
}

export function submitParentRating(model: InteractiveDemoModel, stars: number): InteractiveDemoModel {
  return humanStep(model, { type: "submit_parent_rating", stars }, "הדירוג נשלח.");
}

export function reportCashPayment(model: InteractiveDemoModel): InteractiveDemoModel {
  return humanStep(model, { type: "report_cash_payment" }, "דיווחת על התשלום.");
}

export function acceptIncomingBooking(model: InteractiveDemoModel): InteractiveDemoModel {
  return humanStep(model, { type: "accept_booking" }, "אישרת את הבקשה.");
}

export function markDemoArrival(model: InteractiveDemoModel): InteractiveDemoModel {
  return humanStep(model, { type: "mark_sitter_arrived" }, "סימנת שהגעת.");
}

export function requestDemoShiftEnd(model: InteractiveDemoModel): InteractiveDemoModel {
  return humanStep(model, { type: "request_shift_end" }, "ביקשת לסיים את המשמרת.");
}

export function confirmDemoPaymentReceipt(model: InteractiveDemoModel): InteractiveDemoModel {
  return humanStep(model, { type: "confirm_payment_receipt" }, "אישרת שקיבלת את התשלום.");
}

export function submitSitterFamilyRating(model: InteractiveDemoModel, stars: number): InteractiveDemoModel {
  return humanStep(model, { type: "submit_sitter_rating", stars }, "דירוג המשפחה נשלח.");
}

function humanStep(model: InteractiveDemoModel, action: DemoAction, notice: string): InteractiveDemoModel {
  if (!model.engine) return model;
  const result = dispatchDemo(model.engine, action);
  if (!result.ok) return { ...model, formError: result.message ?? result.reason };
  const paid = result.state.booking?.paymentStatus === "paid";
  return {
    ...model,
    engine: result.state,
    screen: paid ? "complete" : "dashboard",
    formError: null,
    mobileNotice: notice
  };
}

export function pauseInteractiveDemo(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine) return model;
  return { ...model, engine: pauseDemo(model.engine) };
}

export function resumeInteractiveDemo(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine) return model;
  return { ...model, engine: unpauseDemo(model.engine) };
}

export function restartInteractiveDemo(model: InteractiveDemoModel): InteractiveDemoModel {
  if (!model.engine) return createInteractiveDemoModel();
  return {
    screen: "dashboard",
    engine: restartDemo(model.engine),
    form: defaultIsraelSearchFields(),
    formError: null,
    mobileNotice: null
  };
}

export function bookingStatusLines(state: DemoState | null): string[] {
  if (!state) return [];
  const lines: string[] = [];
  if (state.events.some((event) => event.type === "booking_request_sent")) lines.push(DEMO_STATUS_REQUEST_SENT);
  if (state.events.some((event) => event.type === "incoming_request_received")) {
    lines.push(DEMO_STATUS_REQUEST_RECEIVED);
  }
  if (state.events.some((event) => event.type === "booking_accepted")) lines.push(DEMO_STATUS_SHIFT_APPROVED);
  return lines;
}

export function demoResultSitters(state: DemoState | null): readonly DemoSitter[] {
  if (!state) return [];
  return listDemoSearchResults(state);
}

export function demoPhase(state: DemoState | null) {
  if (!state) return "dashboard" as const;
  return deriveDemoPhase(state);
}
