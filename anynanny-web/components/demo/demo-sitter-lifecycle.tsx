"use client";

import { useState } from "react";
import { Check, Eye, Shield, ShieldCheck, Star, X } from "lucide-react";
import { AnynannyMascotPortrait } from "@/components/brand/anynanny-mascot-portrait";
import { DemoCompletionActions } from "@/components/demo/demo-completion-actions";
import { DashboardStatusCard } from "@/components/dashboard/dashboard-status-card";
import { SitterManualPaymentConfirmPanel } from "@/components/session/sitter-manual-payment-confirm-panel";
import { SitterMandatoryRatingPanel } from "@/components/session/sitter-mandatory-rating-panel";
import { SessionFinalSummary } from "@/components/session/session-final-summary";
import { DoubleShakeCircleButton } from "@/components/session/double-shake-circle-button";
import { SITTER_VERIFIED_PARENTS_ONLY_HELP, SITTER_VERIFIED_PARENTS_ONLY_LABEL } from "@/lib/trust/request-recipient-filters";
import { findDemoSitter } from "@/lib/demo/simulation/fixtures";
import { readSitterActivationWindowOpen } from "@/lib/demo/simulation/engine";
import type { DemoState } from "@/lib/demo/simulation/types";
import { fictionalElapsedSeconds, fictionalShiftAmountNis, formatDemoElapsed } from "@/lib/demo/shell/shift-plan";
import { DEMO_COMPLETION_BODY, DEMO_COMPLETION_INVITE, DEMO_COMPLETION_TITLE, type InteractiveDemoModel } from "@/lib/demo/shell/parent-flow";

type CompletionCta = {
  label: string;
  href: string;
  category: string;
};

type SitterActions = {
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

const ARRIVAL_HINT = "המשמרת התחילה — אפשר ללחוץ הגעתי";
const WAITING_PARENT = "ממתין לאישור הורה...";
const ACTIVE_LABEL = "משמרת פעילה";
const WAITING_END = "ממתין לאישור סיום מההורה...";
const FICTIONAL_SITTER_ID = "AN-1042";

function scheduleLabel(startMs: number, endMs: number): { day: string; range: string } {
  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString("he-IL", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jerusalem"
    });
  return {
    day: new Date(startMs).toLocaleDateString("he-IL", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Asia/Jerusalem"
    }),
    range: `${clock(startMs)}–${clock(endMs)}`
  };
}

function SitterHomeCard({ firstName, rating, reviewCount }: { firstName: string; rating: number; reviewCount: number }) {
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <section
      data-testid="demo-sitter-home"
      className="relative isolate w-full min-w-0 overflow-visible rounded-[1.35rem] border border-[#C9E8D4] bg-white px-2.5 pb-3 pt-2.5 shadow-[0_10px_24px_-18px_rgba(14,90,60,0.35)]"
    >
      <div className="flex min-w-0 items-start justify-between gap-2" dir="ltr">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5 text-right" dir="rtl">
          <h1 className="w-full break-words text-right text-base font-bold leading-tight text-[#001F3F] min-[360px]:text-lg" data-testid="demo-greeting">
            שלום, {firstName}!
          </h1>
          <span
            className="inline-flex w-fit max-w-full shrink-0 items-center gap-1 rounded-md border border-purple-200 bg-purple-100 px-2 py-0.5 text-[12px] font-bold text-purple-800"
            dir="ltr"
            data-testid="demo-sitter-id"
          >
            <span>{FICTIONAL_SITTER_ID}</span>
            <span className="text-[11px] font-normal text-purple-500">ID</span>
          </span>
          <div className="inline-flex w-fit max-w-full shrink-0 flex-wrap items-center gap-1 rounded-md border border-amber-200/60 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
            <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" aria-hidden />
            <span>{rating.toFixed(1)}</span>
            <span className="text-[13px] text-slate-400">({reviewCount} חוות דעת)</span>
          </div>
        </div>
        <div className="relative shrink-0" style={{ width: "clamp(92px, 28vw, 108px)", height: "clamp(92px, 28vw, 108px)" }}>
          <div className="absolute inset-[5px] overflow-hidden rounded-full bg-[#F4FBF7] shadow-[0_12px_24px_-14px_rgba(0,31,63,0.55)]">
            <AnynannyMascotPortrait className="h-full w-full" alt="דמות AnyNanny בדיונית" />
          </div>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex translate-y-1/4 items-center justify-center">
            <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#0E9F6E] px-2 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm ring-2 ring-white min-[360px]:text-[11px]">
              <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden />
              <span className="whitespace-nowrap">זהות מאומתת</span>
            </span>
          </span>
        </div>
      </div>
      <div className="mt-3" dir="rtl">
        <div className="flex h-11 min-h-11 items-center gap-1.5 rounded-xl border border-[#9ED9B5] bg-[#E8F8EF] px-1.5">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(event) => setVerifiedOnly(event.target.checked)}
            className="h-[18px] w-[18px] shrink-0 rounded border-[#7DCAA0] accent-[#00A86B]"
            aria-label={SITTER_VERIFIED_PARENTS_ONLY_LABEL}
          />
          <span className="min-w-0 flex-1 text-right text-[11px] font-medium leading-tight tracking-tight text-[#001F3F] min-[390px]:text-xs">
            {SITTER_VERIFIED_PARENTS_ONLY_LABEL}
          </span>
          <button
            type="button"
            aria-expanded={helpOpen}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#9ED9B5] text-xs font-bold text-[#0E9F6E]"
            onClick={() => setHelpOpen((open) => !open)}
          >
            ?
          </button>
        </div>
        {helpOpen ? <p className="mt-1 text-right text-[12px] leading-relaxed text-slate-600">{SITTER_VERIFIED_PARENTS_ONLY_HELP}</p> : null}
      </div>
    </section>
  );
}

function ArrivalHint() {
  return (
    <p
      role="status"
      data-testid="demo-sitter-arrival-hint"
      className="mb-2 w-full max-w-[20rem] rounded-2xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-900 shadow-sm"
    >
      {ARRIVAL_HINT}
    </p>
  );
}

export function DemoSitterLifecycle({
  model,
  actions,
  completionCta,
  error
}: {
  model: InteractiveDemoModel;
  actions: SitterActions;
  completionCta: CompletionCta | null;
  error: string | null;
}) {
  const state = model.engine;
  const booking = state?.booking ?? null;
  const sitter = booking ? findDemoSitter(booking.sitterId) : findDemoSitter("demo-sitter-01");
  const firstName = sitter?.firstName ?? "מאיה";
  const rating = sitter?.rating ?? 4.9;
  const reviewCount = sitter?.reviewCount ?? 18;
  const complete = model.screen === "complete" || booking?.paymentStatus === "paid";

  return (
    <div className="space-y-3 pb-8" data-testid="demo-sitter-lifecycle">
      <SitterHomeCard firstName={firstName} rating={rating} reviewCount={reviewCount} />
      {state && booking && !complete ? <SitterStage state={state} error={error} actions={actions} /> : null}
      {state && booking && complete ? (
        <SitterComplete state={state} actions={actions} completionCta={completionCta} />
      ) : null}
    </div>
  );
}

function SitterStage({
  state,
  error,
  actions
}: {
  state: DemoState;
  error: string | null;
  actions: SitterActions;
}) {
  const booking = state.booking;
  if (!booking) return null;
  const parent = state.parent;
  const schedule = scheduleLabel(booking.startMs, booking.endMs);
  const activationOpen = readSitterActivationWindowOpen(state);
  const elapsed = fictionalElapsedSeconds(state);
  const amount = fictionalShiftAmountNis(state);
  const canEnd = state.clock.nowMs >= booking.endMs;
  const [parentOpen, setParentOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  if (booking.status === "pending") {
    return (
      <DashboardStatusCard
        tone="amber"
        collapsedSummary="בקשת משמרת חדשה"
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        onDismiss={() => setCollapsed(true)}
      >
        <article className="space-y-4 rounded-3xl border border-amber-200 bg-[#FFFEFA] p-4 text-right shadow-sm" dir="rtl" data-testid="demo-sitter-request">
          <div className="space-y-1">
            <p className="text-sm font-bold text-amber-900">בקשת משמרת חדשה</p>
            <p className="text-sm font-bold text-[#001F3F]">
              {parent.firstName} {parent.lastName}
            </p>
            <button
              type="button"
              data-testid="demo-open-parent-profile"
              onClick={() => setParentOpen((open) => !open)}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-xs font-bold text-violet-700"
            >
              <Eye className="h-4 w-4 shrink-0" aria-hidden />
              פרטי ההורה
            </button>
          </div>
          {parentOpen ? (
            <article data-testid="demo-parent-profile" className="rounded-2xl bg-[#FDFBF6] px-3 py-3 text-sm leading-relaxed text-slate-700">
              <h4 className="text-base font-bold text-[#001F3F]">
                {parent.firstName} {parent.lastName}
              </h4>
              <p>
                גיל {parent.age} · {parent.city}
              </p>
              <p>
                {parent.childrenCount} ילדים, גילאים {parent.childrenAges}
              </p>
              <p>{parent.description}</p>
            </article>
          ) : null}
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
            <Shield className="h-3.5 w-3.5" aria-hidden />
            ביטחון ודיווח
          </span>
          <p className="text-sm font-semibold text-slate-700">
            {schedule.day}
            {" · "}
            <span dir="ltr" className="inline-block tabular-nums">
              {schedule.range}
            </span>
          </p>
          <p className="text-xs leading-relaxed text-slate-600">יש לאשר או לדחות את הבקשה לפני שתוכלי להתחיל את המשמרת.</p>
          {rejectNote ? <p className="text-xs font-semibold text-rose-800">בהדגמה ממשיכים דרך אישור הבקשה.</p> : null}
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              data-testid="demo-sitter-accept"
              onClick={actions.onAccept}
              className="inline-flex flex-row-reverse items-center justify-center gap-2 rounded-xl bg-[#001F3F] px-4 py-3 text-sm font-bold text-white"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden />
              אשר בקשה
            </button>
            <button
              type="button"
              data-testid="demo-sitter-reject"
              onClick={() => setRejectNote(true)}
              className="inline-flex flex-row-reverse items-center justify-center gap-2 rounded-xl border-2 border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-800"
            >
              <X className="h-4 w-4 shrink-0" aria-hidden />
              דחה בקשה
            </button>
          </div>
        </article>
      </DashboardStatusCard>
    );
  }

  return (
    <DashboardStatusCard
      key={booking.status}
      tone="emerald"
      collapsedSummary={booking.status === "parent_started" ? ACTIVE_LABEL : "המשמרת"}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed((value) => !value)}
      onDismiss={() => setCollapsed(true)}
    >
      <div className="flex flex-col items-center gap-3 rounded-[1.35rem] bg-white px-3 py-4">
        {booking.status === "approved" && activationOpen ? <ArrivalHint /> : null}
        {booking.status === "approved" ? (
          <DoubleShakeCircleButton
            label={activationOpen ? "הגעתי! התחלת משמרת" : "המשמרת תיכף תתחיל."}
            variant="emerald"
            presentational={!activationOpen}
            onClick={actions.onArrive}
            testId="demo-sitter-arrive"
          />
        ) : null}
        {booking.status === "sitter_started" ? (
          <DoubleShakeCircleButton label={WAITING_PARENT} variant="waiting-navy" presentational testId="demo-sitter-waiting-parent" />
        ) : null}
        {booking.status === "parent_started" ? (
          <>
            <DoubleShakeCircleButton
              label={ACTIVE_LABEL}
              subLabel={formatDemoElapsed(elapsed)}
              variant="navy"
              presentational
              testId="demo-sitter-active"
            />
            <button
              type="button"
              data-testid="demo-sitter-end"
              disabled={!canEnd}
              onClick={actions.onRequestEnd}
              className="w-full max-w-[17rem] rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-900 disabled:opacity-60"
            >
              סיום משמרת
            </button>
          </>
        ) : null}
        {booking.status === "sitter_ended" ? (
          <DoubleShakeCircleButton label={WAITING_END} variant="waiting-salmon" presentational testId="demo-sitter-waiting-end" />
        ) : null}
        {booking.status === "completed" && booking.paymentStatus === "unpaid" ? (
          <div className="w-full max-w-[18rem] space-y-1 rounded-2xl border border-amber-100 bg-amber-50/60 p-4 text-center">
            <h3 className="text-xs font-bold text-amber-800">ההורה אישר את סיום המשמרת!</h3>
            <p className="text-[13px] leading-normal text-amber-700">ההורה נמצא כעת בשלב ביצוע התשלום. מיד אחר כך אפשר לאשר את הקבלה.</p>
          </div>
        ) : null}
        {booking.paymentStatus === "awaiting_sitter_confirmation" ? (
          <SitterManualPaymentConfirmPanel amountNis={amount} paymentMethod="cash" onConfirm={actions.onConfirmPay} onDeny={() => undefined} />
        ) : null}
        {booking.paymentStatus === "awaiting_sitter_rating" ? (
          <div data-testid="demo-sitter-rating-panel">
            <SitterMandatoryRatingPanel errorMessage={error} onComplete={(stars) => actions.onRateSitter(stars)} />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm font-semibold text-rose-700">
            {error}
          </p>
        ) : null}
      </div>
    </DashboardStatusCard>
  );
}

function SitterComplete({
  state,
  actions,
  completionCta
}: {
  state: DemoState;
  actions: SitterActions;
  completionCta: CompletionCta | null;
}) {
  const elapsed = fictionalElapsedSeconds(state);
  const amount = fictionalShiftAmountNis(state);
  return (
    <section className="space-y-4 text-center" data-testid="demo-complete">
      <SessionFinalSummary elapsedSeconds={elapsed} amountNis={amount} paymentStatusLabel="שולם במזומן בהדגמה" />
      <h2 className="text-2xl font-bold text-[#001F3F]">{DEMO_COMPLETION_TITLE}</h2>
      <p className="text-sm leading-relaxed text-slate-700">{DEMO_COMPLETION_BODY}</p>
      <p className="text-sm leading-relaxed text-slate-700">{DEMO_COMPLETION_INVITE}</p>
      <DemoCompletionActions
        completionCta={completionCta}
        onFinish={actions.onOpenFeedback}
        onRestart={actions.onRestart}
        onOtherRole={actions.onOtherRole}
      />
    </section>
  );
}
