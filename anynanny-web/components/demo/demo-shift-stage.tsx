"use client";

import { useState } from "react";
import { ManualPaymentPanel } from "@/components/billing/ManualPaymentPanel";
import { ParentSessionRatingPanel } from "@/components/session/parent-session-rating-panel";
import { SessionFinalSummary } from "@/components/session/session-final-summary";
import { SitterMandatoryRatingPanel } from "@/components/session/sitter-mandatory-rating-panel";
import { SitterManualPaymentConfirmPanel } from "@/components/session/sitter-manual-payment-confirm-panel";
import {
  SESSION_ACTION_CIRCLE_STYLE,
  SESSION_CIRCLE_INNER_CLASS,
  SESSION_CIRCLE_SHELL_CLASS,
  SESSION_CIRCLE_SIZE_CLASS
} from "@/lib/session/session-circle";
import { DemoAvatar } from "@/components/demo/demo-avatar";
import { DemoCompletionActions } from "@/components/demo/demo-completion-actions";
import { DemoSitterLifecycle } from "@/components/demo/demo-sitter-lifecycle";
import { findDemoSitter } from "@/lib/demo/simulation/fixtures";
import { readSitterActivationWindowOpen } from "@/lib/demo/simulation/engine";
import type { DemoBooking, DemoSitter, DemoState } from "@/lib/demo/simulation/types";
import { israelWallFromMs, simulationClockShort } from "@/lib/demo/shell/search-clock";
import {
  displayedSitterRating,
  fictionalElapsedSeconds,
  fictionalShiftAmountNis,
  formatDemoElapsed
} from "@/lib/demo/shell/shift-plan";
import {
  DEMO_COMPLETION_BODY,
  DEMO_COMPLETION_INVITE,
  DEMO_COMPLETION_TITLE,
  type InteractiveDemoModel
} from "@/lib/demo/shell/parent-flow";

type CompletionCta = {
  label: string;
  href: string;
  category: string;
};

type ShiftActions = {
  onConfirmArrival: () => void;
  onConfirmEnd: () => void;
  onRateParent: (stars: number) => void;
  onReportPaid: () => void;
  onAccept: () => void;
  onArrive: () => void;
  onRequestEnd: () => void;
  onConfirmPay: () => void;
  onRateSitter: (stars: number) => void;
  onOpenFeedback: () => void;
  onRestart: () => void;
  onRoles: () => void;
  onOtherRole: () => void;
};

export function DemoShiftStage({
  model,
  actions,
  completionCta = null
}: {
  model: InteractiveDemoModel;
  actions: ShiftActions;
  completionCta?: CompletionCta | null;
}) {
  const state = model.engine;
  if (!state?.booking) return null;
  if (model.screen === "profile") return null;
  if (state.humanRole === "sitter") {
    return (
      <DemoSitterLifecycle
        model={model}
        error={model.formError}
        completionCta={completionCta}
        actions={actions}
      />
    );
  }
  if (model.screen === "complete" || state.booking.paymentStatus === "paid") {
    return <Completion state={state} actions={actions} completionCta={completionCta} />;
  }
  return <LiveShift state={state} error={model.formError} actions={actions} />;
}

function LiveShift({
  state,
  error,
  actions
}: {
  state: DemoState;
  error: string | null;
  actions: ShiftActions;
}) {
  const booking = state.booking;
  if (!booking) return null;
  const sitter = findDemoSitter(booking.sitterId);
  const parent = state.parent;
  const start = israelWallFromMs(booking.startMs);
  const end = israelWallFromMs(booking.endMs);
  const amount = fictionalShiftAmountNis(state);
  const elapsed = fictionalElapsedSeconds(state);
  const humanParent = state.humanRole === "parent";
  const activationOpen = readSitterActivationWindowOpen(state);
  const [method, setMethod] = useState<"cash" | "bit" | "paybox" | null>("cash");
  const [parentOpen, setParentOpen] = useState(false);

  return (
    <section className="space-y-3" data-testid="demo-shift">
      <div className="flex items-center justify-between gap-3" dir="ltr">
        <div className="min-w-0 text-right" dir="rtl">
          <p className="text-xl font-bold text-[#001F3F]" data-testid="demo-greeting">
            שלום, {humanParent ? parent.firstName : sitter?.firstName ?? "בייביסיטרית"}!
          </p>
          <p className="mt-1 text-xs text-slate-500" data-testid="demo-clock">
            {simulationClockShort(state.clock.nowMs)}
          </p>
        </div>
        <div className="h-16 w-16 overflow-hidden rounded-full border-[3px] border-white shadow-[0_12px_24px_-14px_rgba(0,31,63,0.55)]">
          <DemoAvatar
            personId={humanParent ? parent.id : booking.sitterId}
            name={humanParent ? parent.firstName : sitter?.firstName ?? "בייביסיטרית"}
          />
        </div>
      </div>
      <article className="rounded-[1.75rem] bg-[#FFFEFA] px-4 py-4 shadow-[0_18px_40px_-28px_rgba(70,60,40,0.28)]">
        <p className="text-xs font-bold text-slate-500">{humanParent ? "המשמרת שלך" : "המשמרת שהתקבלה"}</p>
        <h2 className="mt-1 text-lg font-bold text-[#001F3F]">
          {sitter ? `${sitter.firstName} ${sitter.lastName}` : "בייביסיטרית"} · {parent.firstName} {parent.lastName}
        </h2>
        <p className="mt-1 text-sm text-slate-600" dir="ltr">
          {start.date} {start.hour}:{start.minute}–{end.hour}:{end.minute}
        </p>
        <p className="mt-2 text-sm font-semibold text-[#001F3F]">
          {statusCopy(state)} · {formatDemoElapsed(elapsed)}
        </p>
      </article>

      {booking.status === "pending" && !humanParent ? (
        <div className="rounded-3xl border border-[#001F3F]/10 bg-white p-4">
          <h3 className="text-base font-bold text-[#001F3F]">בקשת משמרת חדשה</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            {parent.firstName} {parent.lastName}, גיל {parent.age}, {parent.city}. {parent.childrenCount} ילדים ({parent.childrenAges}).
          </p>
          <p className="mt-2 text-sm text-slate-600">{parent.description}</p>
          <button type="button" data-testid="demo-open-parent-profile" className={secondaryClass} onClick={() => setParentOpen(true)}>
            לפרופיל ההורה
          </button>
          {parentOpen ? (
            <article data-testid="demo-parent-profile" className="mt-3 rounded-2xl bg-[#FDFBF6] px-3 py-3 text-sm leading-relaxed text-slate-700">
              <h4 className="text-base font-bold text-[#001F3F]">
                {parent.firstName} {parent.lastName}
              </h4>
              <p>גיל {parent.age} · {parent.city}</p>
              <p>
                {parent.childrenCount} ילדים, גילאים {parent.childrenAges}
              </p>
              <p>{parent.description}</p>
              <p className="text-xs text-slate-500">מזהה הדגמה: {parent.publicId}</p>
            </article>
          ) : null}
          <button type="button" data-testid="demo-sitter-accept" className={primaryClass} onClick={actions.onAccept}>
            אישור הבקשה
          </button>
        </div>
      ) : null}

      {booking.status === "approved" && humanParent ? (
        <Circle label="ממתינים להגעת הבייביסיטרית" tone="navy" />
      ) : null}
      {booking.status === "approved" && !humanParent ? (
        <CircleButton
          testId="demo-sitter-arrive"
          label={activationOpen ? "הגעתי! התחלת משמרת" : "המשמרת תיכף תתחיל"}
          disabled={!activationOpen}
          onClick={actions.onArrive}
        />
      ) : null}
      {booking.status === "sitter_started" && humanParent ? (
        <CircleButton testId="demo-confirm-arrival" label="אשרו הגעה" onClick={actions.onConfirmArrival} />
      ) : null}
      {booking.status === "sitter_started" && !humanParent ? <Circle label="ממתינים לאישור ההורה" tone="navy" /> : null}

      {booking.status === "parent_started" ? (
        <Circle label={formatDemoElapsed(elapsed)} tone="emerald" sub="המשמרת פעילה" />
      ) : null}
      {booking.status === "parent_started" && !humanParent && state.clock.nowMs >= booking.endMs ? (
        <button type="button" data-testid="demo-sitter-end" className={primaryClass} onClick={actions.onRequestEnd}>
          סיום משמרת
        </button>
      ) : null}

      {booking.status === "sitter_ended" && humanParent ? (
        <CircleButton testId="demo-confirm-end" label="אשרו סיום" onClick={actions.onConfirmEnd} />
      ) : null}
      {booking.status === "sitter_ended" && !humanParent ? <Circle label="ממתינים לאישור סיום" tone="navy" /> : null}

      {booking.status === "completed" && booking.parentRating == null && humanParent ? (
        <div data-testid="demo-rating-panel">
          <ParentSessionRatingPanel
            sitterName={sitter?.firstName ?? "הבייביסיטרית"}
            errorMessage={error}
            onSubmitRating={(stars) => actions.onRateParent(stars)}
          />
        </div>
      ) : null}

      {booking.status === "completed" && booking.parentRating != null && booking.paymentStatus === "unpaid" && humanParent ? (
        <div data-testid="demo-payment-panel">
          <ManualPaymentPanel
            elapsedSeconds={elapsed}
            sitterBaseNis={amount}
            destinations={{
              bookingId: booking.id,
              cash: { available: true },
              bit: { available: false },
              paybox: { available: false }
            }}
            selectedMethod={method}
            onSelectMethod={(method) => setMethod(method)}
            onReportPaid={actions.onReportPaid}
            errorMessage={error}
          />
        </div>
      ) : null}

      {booking.paymentStatus === "awaiting_sitter_confirmation" && humanParent ? (
        <p className="rounded-2xl bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-950">ממתין לאישור קבלת התשלום מהבייביסיטרית.</p>
      ) : null}
      {booking.paymentStatus === "awaiting_sitter_confirmation" && !humanParent ? (
        <SitterManualPaymentConfirmPanel amountNis={amount} paymentMethod="cash" onConfirm={actions.onConfirmPay} onDeny={() => undefined} />
      ) : null}

      {booking.paymentStatus === "awaiting_sitter_rating" && !humanParent ? (
        <div data-testid="demo-sitter-rating-panel">
          <SitterMandatoryRatingPanel errorMessage={error} onComplete={(stars) => actions.onRateSitter(stars)} />
        </div>
      ) : null}
      {booking.paymentStatus === "awaiting_sitter_rating" && humanParent ? (
        <p className="rounded-2xl bg-emerald-50 px-3 py-3 text-sm font-semibold text-emerald-950">התשלום אושר. הבייביסיטרית מדרגת את המשפחה.</p>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function Completion({
  state,
  actions,
  completionCta
}: {
  state: DemoState;
  actions: ShiftActions;
  completionCta: CompletionCta | null;
}) {
  const booking = state.booking;
  const sitter = booking ? findDemoSitter(booking.sitterId) : null;
  const amount = fictionalShiftAmountNis(state);
  const elapsed = fictionalElapsedSeconds(state);
  return (
    <section className="space-y-4 text-center" data-testid="demo-complete">
      <SessionFinalSummary
        elapsedSeconds={elapsed}
        amountNis={amount}
        paymentStatusLabel="שולם במזומן בהדגמה"
      />
      <h2 className="text-2xl font-bold text-[#001F3F]">{DEMO_COMPLETION_TITLE}</h2>
      <p className="text-sm leading-relaxed text-slate-700">{DEMO_COMPLETION_BODY}</p>
      <p className="text-sm leading-relaxed text-slate-700">{DEMO_COMPLETION_INVITE}</p>
      {sitter && booking ? (
        <UpdatedRating sitter={sitter} booking={booking} />
      ) : null}
      <DemoCompletionActions
        completionCta={completionCta}
        onFinish={actions.onOpenFeedback}
        onRestart={actions.onRestart}
        onOtherRole={actions.onOtherRole}
      />
    </section>
  );
}

function Circle({ label, sub, tone }: { label: string; sub?: string; tone: "navy" | "emerald" }) {
  const color = tone === "emerald" ? "bg-emerald-600 ring-emerald-300/40" : "bg-[#001F3F] ring-[#001F3F]/25";
  return (
    <div className="flex justify-center">
      <div style={SESSION_ACTION_CIRCLE_STYLE} className={`${SESSION_CIRCLE_SIZE_CLASS} ${SESSION_CIRCLE_SHELL_CLASS} ${color}`}>
        <div className={SESSION_CIRCLE_INNER_CLASS}>
          {sub ? <p className="text-xs font-semibold text-white/80">{sub}</p> : null}
          <p className="px-3 text-sm font-bold leading-tight text-white">{label}</p>
        </div>
      </div>
    </div>
  );
}

function CircleButton({
  label,
  onClick,
  testId,
  disabled = false
}: {
  label: string;
  onClick: () => void;
  testId: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex justify-center">
      <button
        type="button"
        data-testid={testId}
        disabled={disabled}
        onClick={onClick}
        style={SESSION_ACTION_CIRCLE_STYLE}
        className={`${SESSION_CIRCLE_SIZE_CLASS} ${SESSION_CIRCLE_SHELL_CLASS} bg-[#001F3F] text-white ring-[#001F3F]/25 transition active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:opacity-60`}
      >
        <span className={`${SESSION_CIRCLE_INNER_CLASS} text-sm font-bold`}>{label}</span>
      </button>
    </div>
  );
}

function UpdatedRating({ sitter, booking }: { sitter: DemoSitter; booking: DemoBooking }) {
  const shown = displayedSitterRating(sitter, booking);
  return (
    <p className="text-sm font-semibold text-[#001F3F]" data-testid="demo-updated-rating">
      {sitter.firstName} {sitter.lastName} · דירוג מעודכן {shown.rating.toFixed(1)} ({shown.reviewCount} חוות דעת) · דירוג ההורה{" "}
      {booking.parentRating ?? "—"} · דירוג המשפחה {booking.sitterRating ?? "—"}
    </p>
  );
}

function statusCopy(state: DemoState): string {
  const booking = state.booking;
  if (!booking) return "";
  if (booking.paymentStatus === "paid") return "המשמרת הושלמה";
  switch (booking.status) {
    case "pending":
      return "בקשה ממתינה";
    case "approved":
      return "המשמרת אושרה";
    case "sitter_started":
      return "הבייביסיטרית הגיעה";
    case "parent_started":
      return "המשמרת פעילה";
    case "sitter_ended":
      return "בקשת סיום";
    case "completed":
      return booking.parentRating == null ? "ממתינים לדירוג" : "ממתינים לתשלום";
    default:
      return "";
  }
}

const primaryClass =
  "mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#001F3F] px-5 text-sm font-bold text-white transition active:scale-[0.99]";
const secondaryClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#001F3F]/15 bg-white px-4 text-sm font-bold text-[#001F3F]";
