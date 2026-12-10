"use client";

import { bookingStatusLines } from "@/lib/demo/shell/parent-flow";
import { simulationClockShort } from "@/lib/demo/shell/search-clock";
import { findDemoSitter } from "@/lib/demo/simulation/fixtures";
import type { DemoState } from "@/lib/demo/simulation/types";

export function DemoCounterpart({ state }: { state: DemoState | null }) {
  const humanParent = state?.humanRole !== "sitter";
  const title = humanParent ? "הצד של הבייביסיטרית" : "הצד של ההורה";
  const sitterId = state?.booking?.sitterId ?? state?.selectedSitterId ?? null;
  const sitter = sitterId ? findDemoSitter(sitterId) : null;
  const lines = bookingStatusLines(state);

  return (
    <aside
      aria-label={title}
      data-testid="demo-scripted-column"
      inert
      className="min-w-0 px-4 py-6 pointer-events-none"
    >
      <div className="rounded-[1.75rem] border border-[#001F3F]/10 bg-white p-4 shadow-[0_18px_40px_-28px_rgba(70,60,40,0.28)]">
        <p className="text-xs font-bold text-slate-500">תצוגה לקריאה בלבד</p>
        <h2 className="mt-1 text-lg font-bold text-[#001F3F]">{title}</h2>
        <CounterpartBody state={state} sitterName={sitter ? `${sitter.firstName} ${sitter.lastName}` : null} lines={lines} />
      </div>
    </aside>
  );
}

function CounterpartBody({
  state,
  sitterName,
  lines
}: {
  state: DemoState | null;
  sitterName: string | null;
  lines: string[];
}) {
  if (!state) return <p className="mt-3 text-sm leading-relaxed text-slate-600">ההדגמה עוד לא התחילה.</p>;
  const booking = state.booking;
  const parentName = `${state.parent.firstName} ${state.parent.lastName}`;
  return (
    <div className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
      <p className="text-xs text-slate-500" data-testid="demo-scripted-clock">
        {simulationClockShort(state.clock.nowMs)}
      </p>
      <p className="font-bold text-[#001F3F]">{state.humanRole === "parent" ? sitterName ?? "ממתינה לבקשה" : parentName}</p>
      <p data-testid="demo-scripted-status">{scriptedCopy(state)}</p>
      {booking ? (
        <p>
          תשלום: {paymentCopy(booking.paymentStatus)}
          {booking.parentRating != null ? ` · דירוג בייביסיטרית ${booking.parentRating}` : ""}
          {booking.sitterRating != null ? ` · דירוג משפחה ${booking.sitterRating}` : ""}
        </p>
      ) : null}
      {lines.length > 0 ? (
        <ul className="space-y-1">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function scriptedCopy(state: DemoState): string {
  const booking = state.booking;
  if (!booking) return state.humanRole === "parent" ? "ממתינה לבקשת משמרת מההורה." : "ההורה עוד לא שלח בקשה.";
  if (booking.paymentStatus === "paid") return "המשמרת נסגרה בהדגמה.";
  if (booking.paymentStatus === "awaiting_sitter_confirmation") {
    return state.humanRole === "parent" ? "הבייביסיטרית בודקת את דיווח התשלום." : "ההורה דיווח על תשלום במזומן.";
  }
  if (booking.paymentStatus === "awaiting_sitter_rating") {
    return state.humanRole === "parent" ? "הבייביסיטרית מדרגת את המשפחה." : "התשלום אושר. נשאר לדרג את המשפחה.";
  }
  switch (booking.status) {
    case "pending":
      return state.humanRole === "sitter" ? "ההורה שלח בקשת משמרת." : "הבקשה ממתינה.";
    case "approved":
      return state.humanRole === "parent" ? "המשמרת אושרה. ממתינים לחלון ההגעה." : "המשמרת אושרה.";
    case "sitter_started":
      return state.humanRole === "parent" ? "הבייביסיטרית סימנה הגעה." : "ההורה מתבקש לאשר הגעה.";
    case "parent_started":
      return "המשמרת פעילה.";
    case "sitter_ended":
      return state.humanRole === "parent" ? "הבייביסיטרית ביקשה לסיים." : "ההורה מתבקש לאשר סיום.";
    case "completed":
      return booking.parentRating == null ? "המשמרת הסתיימה וממתינה לדירוג." : "הדירוג נשמר. ממתינים לתשלום.";
    default:
      return "";
  }
}

function paymentCopy(status: string): string {
  switch (status) {
    case "unpaid":
      return "טרם שולם";
    case "awaiting_sitter_confirmation":
      return "ממתין לאישור קבלה";
    case "awaiting_sitter_rating":
      return "התקבל, ממתין לדירוג";
    case "paid":
      return "שולם במזומן";
    default:
      return status;
  }
}
