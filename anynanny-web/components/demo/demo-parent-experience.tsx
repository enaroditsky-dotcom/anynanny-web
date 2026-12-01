"use client";

import { useState } from "react";
import { IdCard, Search, Star } from "lucide-react";
import { CityAutocomplete } from "@/components/geo/city-autocomplete";
import { RequiredFieldMark } from "@/components/ui/required-field-mark";
import { LongPrimaryCtaContent } from "@/components/ui/long-primary-cta";
import { DemoAvatar, DemoAvatarFrame, DemoVerifiedChip } from "@/components/demo/demo-avatar";
import { PARENT_DASHBOARD_CARD_CLASS } from "@/components/parent/parent-dashboard-card-art";
import { LONG_PRIMARY_CTA_CLASS, LONG_PRIMARY_CTA_ICON_CLASS, PARENT_SITTER_SEARCH_CTA_LABEL } from "@/lib/ui/long-primary-cta";
import { isIsraelCity, type IsraelCity } from "@/lib/geo/israel-cities";
import { displayedSitterRating } from "@/lib/demo/shell/shift-plan";
import {
  bookingStatusLines,
  demoResultSitters,
  type InteractiveDemoModel
} from "@/lib/demo/shell/parent-flow";
import type { DemoIsraelSearchFields } from "@/lib/demo/shell/search-clock";
import { findDemoSitter } from "@/lib/demo/simulation/fixtures";
import type { DemoParent, DemoSitter, DemoState } from "@/lib/demo/simulation/types";

const FIELD_LABEL = "mb-1.5 flex items-center justify-start gap-1 text-sm font-medium text-[#001F3F]";
const FIELD_CONTROL =
  "box-border block h-11 min-h-11 w-full max-w-full rounded-xl border border-slate-200/80 bg-white px-3 text-base font-medium text-[#001F3F] outline-none transition focus:border-[#001F3F] focus:ring-2 focus:ring-[#001F3F]/15";
const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));
const MINUTES = ["00", "15", "30", "45"];

type DemoParentExperienceProps = {
  model: InteractiveDemoModel;
  onSearch: () => void;
  onDashboard: () => void;
  onResults: () => void;
  onShowBooking: () => void;
  onFormChange: (patch: Partial<DemoIsraelSearchFields>) => void;
  onSubmitSearch: () => void;
  onOpenProfile: (sitterId: string) => void;
  onSendBooking: () => void;
};

export function DemoParentExperience({
  model,
  onSearch,
  onDashboard,
  onResults,
  onShowBooking,
  onFormChange,
  onSubmitSearch,
  onOpenProfile,
  onSendBooking
}: DemoParentExperienceProps) {
  const engine = model.engine;
  if (!engine) return null;

  return (
    <div className="mx-auto w-full min-w-0 max-w-xl px-3 py-4 sm:px-4">
      {model.screen === "dashboard" ? (
        <DashboardView parent={engine.parent} hasBooking={Boolean(engine.booking)} onSearch={onSearch} onShowBooking={onShowBooking} />
      ) : null}
      {model.screen === "search" ? (
        <SearchView
          form={model.form}
          error={model.formError}
          onBack={onDashboard}
          onChange={onFormChange}
          onSubmit={onSubmitSearch}
        />
      ) : null}
      {model.screen === "results" ? (
        <ResultsView
          sitters={demoResultSitters(engine)}
          locked={Boolean(engine.booking)}
          onBack={onDashboard}
          onOpen={onOpenProfile}
        />
      ) : null}
      {model.screen === "profile" ? (
        <ProfileView
          sitterId={engine.booking?.sitterId ?? engine.selectedSitterId}
          paused={engine.clock.paused}
          error={model.formError}
          booked={Boolean(engine.booking)}
          rating={
            engine.booking
              ? displayedSitterRating(
                  findDemoSitter(engine.booking.sitterId) ?? {
                    rating: 0,
                    reviewCount: 0
                  },
                  engine.booking
                )
              : null
          }
          onBack={engine.booking ? onDashboard : onResults}
          onSend={onSendBooking}
        />
      ) : null}
      {model.screen === "booking" ? <BookingView state={engine} onDashboard={onDashboard} /> : null}
    </div>
  );
}

function DashboardView({
  parent,
  hasBooking,
  onSearch,
  onShowBooking
}: {
  parent: DemoParent;
  hasBooking: boolean;
  onSearch: () => void;
  onShowBooking: () => void;
}) {
  const [cardOpen, setCardOpen] = useState(false);
  return (
    <section className={PARENT_DASHBOARD_CARD_CLASS} data-testid="demo-parent-dashboard">
      <div className="relative z-10 flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 items-center justify-between gap-3 pb-3" dir="ltr">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2 text-right" dir="rtl">
            <h1 className="w-full break-words text-right text-xl font-bold leading-snug text-[#001F3F]">שלום, {parent.firstName}!</h1>
            <span
              className="inline-flex w-fit max-w-full shrink-0 items-center gap-1 rounded-md border border-purple-200 bg-purple-100 px-2 py-0.5 text-[12px] font-bold text-purple-800"
              dir="ltr"
            >
              <span>1042</span>
              <span className="text-[11px] font-normal text-purple-500">ID</span>
            </span>
            <div className="inline-flex w-fit max-w-full shrink-0 flex-wrap items-center gap-1 rounded-md border border-amber-200/60 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
              <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" aria-hidden />
              <span>5.0</span>
              <span className="text-[13px] text-slate-400">(2 חוות דעת)</span>
            </div>
          </div>
          <DemoAvatarFrame personId={parent.id} name={`${parent.firstName} ${parent.lastName}`} />
        </div>
        {hasBooking ? (
          <button type="button" className={`${LONG_PRIMARY_CTA_CLASS} shadow-[0_12px_24px_-14px_rgba(0,31,63,0.4)]`} onClick={onShowBooking}>
            לצפייה באישור המשמרת
          </button>
        ) : (
          <button
            type="button"
            data-testid="demo-search-cta"
            className={`${LONG_PRIMARY_CTA_CLASS} shadow-[0_12px_24px_-14px_rgba(0,31,63,0.4)]`}
            style={{ minHeight: 52, fontSize: 18, lineHeight: 1.4 }}
            onClick={onSearch}
          >
            <LongPrimaryCtaContent icon={<Search className={`${LONG_PRIMARY_CTA_ICON_CLASS} text-white`} />}>
              {PARENT_SITTER_SEARCH_CTA_LABEL}
            </LongPrimaryCtaContent>
          </button>
        )}
        <div className="flex min-w-0 items-center justify-center gap-2" dir="rtl">
          <button
            type="button"
            data-testid="demo-parent-card"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#001F3F] bg-[#FFFDF8] px-3.5 text-sm font-bold text-[#001F3F] shadow-sm transition hover:bg-white"
            onClick={() => setCardOpen(true)}
          >
            <IdCard className="h-4 w-4 shrink-0" aria-hidden />
            <span className="whitespace-nowrap">כרטיס הביקור שלי</span>
          </button>
        </div>
      </div>
      {cardOpen ? (
        <div className="mt-4 rounded-2xl border border-[#001F3F]/10 bg-[#FDFBF6] p-3 text-sm leading-relaxed text-slate-700" data-testid="demo-parent-card-panel">
          <p className="font-bold text-[#001F3F]">
            {parent.firstName} {parent.lastName}
          </p>
          <p>
            {parent.city} · {parent.childrenCount} ילדים, גילאים {parent.childrenAges}
          </p>
          <p>{parent.description}</p>
          <button type="button" className="mt-2 min-h-11 text-sm font-bold text-[#001F3F]" onClick={() => setCardOpen(false)}>
            סגירה
          </button>
        </div>
      ) : null}
    </section>
  );
}

function SearchView({
  form,
  error,
  onBack,
  onChange,
  onSubmit
}: {
  form: DemoIsraelSearchFields;
  error: string | null;
  onBack: () => void;
  onChange: (patch: Partial<DemoIsraelSearchFields>) => void;
  onSubmit: () => void;
}) {
  const city = isIsraelCity(form.city) ? form.city : "";
  return (
    <form
      className="space-y-3"
      data-testid="demo-search-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[#001F3F]">חיפוש בייביסיטר</h1>
        <button type="button" className="min-h-11 rounded-full px-3 text-sm font-bold text-[#001F3F]" onClick={onBack}>
          חזרה
        </button>
      </div>
      <p className="text-sm leading-relaxed text-slate-600">
        התאריך והשעות הם לפי שעון ישראל בתוך הסימולציה, ואז מומרים לאותו רגע שהמנוע שומר.
      </p>
      <section className="rounded-3xl border border-slate-200/60 bg-white p-3 shadow-soft">
        <label id="demo-city-label" className={FIELD_LABEL}>
          עיר
          <RequiredFieldMark />
        </label>
        <CityAutocomplete
          value={city}
          invalid={!form.city.trim()}
          labelledBy="demo-city-label"
          inputClassName={FIELD_CONTROL}
          onChange={(next: IsraelCity | "") => onChange({ city: next })}
        />
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="min-w-0">
            <span className={FIELD_LABEL}>
              תאריך בסימולציה
              <RequiredFieldMark />
            </span>
            <input
              className={FIELD_CONTROL}
              dir="ltr"
              type="date"
              name="demo-date"
              required
              value={form.date}
              onChange={(event) => onChange({ date: event.target.value, endDate: event.target.value })}
            />
          </label>
          <label className="min-w-0">
            <span className={FIELD_LABEL}>
              תאריך סיום
              <RequiredFieldMark />
            </span>
            <input
              className={FIELD_CONTROL}
              dir="ltr"
              type="date"
              name="demo-end-date"
              required
              value={form.endDate}
              onChange={(event) => onChange({ endDate: event.target.value })}
            />
          </label>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <ClockSelect
            label="שעת התחלה"
            hour={form.startHour}
            minute={form.startMinute}
            onHour={(startHour) => onChange({ startHour })}
            onMinute={(startMinute) => onChange({ startMinute })}
          />
          <ClockSelect
            label="שעת סיום"
            hour={form.endHour}
            minute={form.endMinute}
            onHour={(endHour) => onChange({ endHour })}
            onMinute={(endMinute) => onChange({ endMinute })}
          />
        </div>
        <details className="mt-3">
          <summary className="min-h-11 cursor-pointer text-sm font-bold text-[#001F3F]">תנאים נוספים</summary>
          <div className="mt-2 grid gap-2">
            <label className="text-sm font-medium">
              דירוג מינימלי
              <select className={FIELD_CONTROL} value={form.minRating} onChange={(event) => onChange({ minRating: event.target.value })}>
                <option value="all">הכל</option>
                <option value="3">3 ומעלה</option>
                <option value="4">4 ומעלה</option>
                <option value="4.5">4.5 ומעלה</option>
                <option value="5">5</option>
              </select>
            </label>
            <label className="text-sm font-medium">
              מחיר מקסימלי לשעה
              <input
                className={FIELD_CONTROL}
                inputMode="numeric"
                value={form.maxHourlyRate}
                onChange={(event) => onChange({ maxHourlyRate: event.target.value })}
              />
            </label>
            <label className="text-sm font-medium">
              ניסיון מינימלי
              <select
                className={FIELD_CONTROL}
                value={form.minExperience}
                onChange={(event) => onChange({ minExperience: event.target.value })}
              >
                <option value="0">ללא הגבלה</option>
                <option value="1">שנה ומעלה</option>
                <option value="3">3 שנים ומעלה</option>
                <option value="5">5 שנים ומעלה</option>
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.verifiedOnly}
                onChange={(event) => onChange({ verifiedOnly: event.target.checked })}
              />
              זהות מאומתת בלבד
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.favoritesOnly}
                onChange={(event) => onChange({ favoritesOnly: event.target.checked })}
              />
              מועדפות בלבד
            </label>
            <p className="text-xs leading-relaxed text-slate-500">בהדגמה הרשימה נשארת עשר הבייביסיטריות הבדיוניות.</p>
          </div>
        </details>
      </section>
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">
          {error}
        </p>
      ) : null}
      <button type="submit" data-testid="demo-search-submit" className={LONG_PRIMARY_CTA_CLASS}>
        {PARENT_SITTER_SEARCH_CTA_LABEL}
      </button>
    </form>
  );
}

function ClockSelect({
  label,
  hour,
  minute,
  onHour,
  onMinute
}: {
  label: string;
  hour: string;
  minute: string;
  onHour: (value: string) => void;
  onMinute: (value: string) => void;
}) {
  const minutes = MINUTES.includes(minute) ? MINUTES : [minute, ...MINUTES];
  return (
    <fieldset className="min-w-0">
      <legend className={FIELD_LABEL}>
        {label}
        <RequiredFieldMark />
      </legend>
      <div className="grid grid-cols-2 gap-1">
        <select aria-label={`${label} שעה`} className={FIELD_CONTROL} dir="ltr" value={hour} onChange={(event) => onHour(event.target.value)}>
          {HOURS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} דקות`}
          className={FIELD_CONTROL}
          dir="ltr"
          value={minute}
          onChange={(event) => onMinute(event.target.value)}
        >
          {minutes.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}

function ResultsView({
  sitters,
  locked,
  onBack,
  onOpen
}: {
  sitters: readonly DemoSitter[];
  locked: boolean;
  onBack: () => void;
  onOpen: (sitterId: string) => void;
}) {
  return (
    <section className="space-y-3" data-testid="demo-results">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[#001F3F]">בייביסיטרים זמינים</h1>
        <button type="button" className="min-h-11 rounded-full px-3 text-sm font-bold text-[#001F3F]" onClick={onBack}>
          חזרה
        </button>
      </div>
      <ul className="space-y-3">
        {sitters.map((sitter) => (
          <li key={sitter.id}>
            <article className="min-w-0 overflow-hidden rounded-2xl border border-navy-header/12 bg-white p-3 shadow-soft">
              <div className="flex min-w-0 items-start justify-between gap-2" dir="rtl">
                <div className="min-w-0 flex-1 text-right">
                  <h2 className="line-clamp-2 break-words text-[1.65rem] font-bold leading-tight text-[#001F3F] sm:text-2xl">
                    {sitter.firstName} {sitter.lastName}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">גיל {sitter.age}</p>
                </div>
                <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                  <RatingBox rating={sitter.rating} reviewCount={sitter.reviewCount} />
                  {sitter.rating >= 4.8 ? <DemoVerifiedChip /> : null}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-900 ring-1 ring-sky-200/80">
                  {experienceLabel(sitter.yearsExperience)}
                </span>
                <span className="rounded-full bg-[#FDFBF6] px-2.5 py-0.5 text-xs font-semibold text-[#001F3F] ring-1 ring-[#001F3F]/10">
                  {sitter.workingCity}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-[#001F3F]">{sitter.hourlyRateNis} ₪ לשעה</p>
              <p className="mt-1 line-clamp-3 text-sm leading-snug text-slate-700">{sitter.description}</p>
              <button
                type="button"
                data-testid={`demo-sitter-card-${sitter.id}`}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#001F3F]/15 bg-[#FDFBF6] px-3 text-sm font-bold text-[#001F3F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F]"
                onClick={() => onOpen(sitter.id)}
                disabled={locked}
              >
                פרופיל וחוות דעת
              </button>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProfileView({
  sitterId,
  paused,
  error,
  booked,
  rating,
  onBack,
  onSend
}: {
  sitterId: string | null;
  paused: boolean;
  error: string | null;
  booked: boolean;
  rating: { rating: number; reviewCount: number } | null;
  onBack: () => void;
  onSend: () => void;
}) {
  const sitter = sitterId ? findDemoSitter(sitterId) : null;
  if (!sitter) return null;
  const shown = rating ?? { rating: sitter.rating, reviewCount: sitter.reviewCount };
  return (
    <article className="rounded-[1.75rem] bg-white p-4 shadow-[0_18px_40px_-28px_rgba(70,60,40,0.28)]" data-testid="demo-profile">
      <button type="button" className="min-h-11 rounded-full px-1 text-sm font-bold text-[#001F3F]" onClick={onBack}>
        {booked ? "חזרה" : "חזרה לתוצאות"}
      </button>
      <div className="mt-2 flex min-w-0 items-center justify-between gap-3" dir="ltr">
        <div className="min-w-0 flex-1 text-right" dir="rtl">
          <h1 className="break-words text-2xl font-bold text-[#001F3F]">
            {sitter.firstName} {sitter.lastName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            גיל {sitter.age} · {sitter.workingCity}
          </p>
          {sitter.rating >= 4.8 ? (
            <div className="mt-2">
              <DemoVerifiedChip />
            </div>
          ) : null}
        </div>
        <div className="h-24 w-24 overflow-hidden rounded-full border-[3px] border-white shadow-[0_12px_24px_-14px_rgba(0,31,63,0.55)]">
          <DemoAvatar personId={sitter.id} name={`${sitter.firstName} ${sitter.lastName}`} />
        </div>
      </div>
      <div className="mt-3 flex justify-end" data-testid="demo-profile-rating">
        <RatingBox rating={shown.rating} reviewCount={shown.reviewCount} />
      </div>
      <dl className="mt-4 space-y-2 text-sm">
        <div>
          <dt className="text-xs text-slate-500">ניסיון</dt>
          <dd className="font-bold">{experienceLabel(sitter.yearsExperience)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">תעריף</dt>
          <dd className="font-bold">{sitter.hourlyRateNis} ₪ לשעה</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm leading-relaxed text-slate-700">{sitter.description}</p>
      {paused ? <p className="mt-3 text-sm font-semibold text-amber-800">ההדגמה מושהית. אפשר לשלוח בקשה, והתגובה תחכה להמשך.</p> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
      {booked ? (
        <p className="mt-3 text-xs text-slate-500">הדירוג המוצג כולל את חוות הדעת מההדגמה הזו.</p>
      ) : (
        <button type="button" data-testid="demo-send-booking" className={`${LONG_PRIMARY_CTA_CLASS} mt-4`} onClick={onSend}>
          שליחת בקשת משמרת
        </button>
      )}
    </article>
  );
}

function BookingView({
  state,
  onDashboard
}: {
  state: DemoState;
  onDashboard: () => void;
}) {
  const sitterId = state.booking?.sitterId ?? state.selectedSitterId;
  const sitter = sitterId ? findDemoSitter(sitterId) : null;
  const lines = bookingStatusLines(state);
  return (
    <section className="space-y-3" data-testid="demo-booking">
      <h1 className="text-xl font-bold text-[#001F3F]">סטטוס הבקשה</h1>
      {sitter ? (
        <p className="text-sm font-semibold text-slate-700">
          {sitter.firstName} {sitter.lastName}
        </p>
      ) : null}
      <ul className="space-y-2">
        {lines.map((line) => (
          <li
            key={line}
            data-testid={
              line === "בקשת המשמרת נשלחה"
                ? "demo-status-sent"
                : line === "הבייביסיטרית קיבלה את הבקשה"
                  ? "demo-status-received"
                  : "demo-status-approved"
            }
            className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm font-bold text-emerald-950"
          >
            {line}
          </li>
        ))}
      </ul>
      <button type="button" className="min-h-11 rounded-full px-3 text-sm font-bold text-[#001F3F]" onClick={onDashboard}>
        חזרה ללוח
      </button>
    </section>
  );
}

function RatingBox({ rating, reviewCount }: { rating: number; reviewCount: number }) {
  return (
    <div className="flex w-fit shrink-0 flex-col items-center gap-0.5 rounded-2xl bg-amber-50 px-3 py-2 ring-1 ring-amber-200/80">
      <Star className="h-5 w-5 fill-amber-400 text-amber-500" aria-hidden />
      <span className="text-sm font-bold tabular-nums text-amber-950">{rating.toFixed(1)}</span>
      <span className="text-[11px] font-medium text-amber-900">{reviewCount} חוות דעת</span>
    </div>
  );
}

function experienceLabel(years: number): string {
  if (years === 1) return "שנת ניסיון";
  return `${years} שנות ניסיון`;
}
