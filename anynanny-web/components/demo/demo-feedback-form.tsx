"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { createApiDemoFeedbackStore } from "@/lib/demo/feedback/api-client";
import type { DemoFeedbackEntrySource, DemoFeedbackRole, DemoFeedbackStore } from "@/lib/demo/feedback/types";
import { DEMO_FEEDBACK_SAVE_ERROR, DEMO_QUESTIONNAIRE_VERSION } from "@/lib/demo/feedback/types";

type Answers = {
  clarity: number | null;
  simplicity: number | null;
  supportsSitter: boolean | null;
  supportsParent: boolean | null;
};

const EMPTY: Answers = {
  clarity: null,
  simplicity: null,
  supportsSitter: null,
  supportsParent: null
};

const PRIMARY_CLASS =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#001F3F] px-5 text-base font-bold text-white transition hover:bg-[#003366] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40";

export function DemoFeedbackForm({
  role,
  entrySource,
  submissionId,
  store = createApiDemoFeedbackStore(),
  onDone,
  onSkip
}: {
  role: DemoFeedbackRole;
  entrySource: DemoFeedbackEntrySource;
  submissionId: string;
  store?: DemoFeedbackStore;
  onDone: () => void;
  onSkip: () => void;
}) {
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const ready =
    answers.clarity != null &&
    answers.simplicity != null &&
    answers.supportsSitter != null &&
    answers.supportsParent != null;

  async function submit() {
    if (!ready || pending || answers.clarity == null || answers.simplicity == null) return;
    if (answers.supportsSitter == null || answers.supportsParent == null) return;
    setPending(true);
    setError(null);
    const result = await store.submit({
      demoRole: role,
      entrySource,
      clarityRating: answers.clarity,
      simplicityRating: answers.simplicity,
      supportsSitterRating: answers.supportsSitter,
      supportsParentRating: answers.supportsParent,
      questionnaireVersion: DEMO_QUESTIONNAIRE_VERSION,
      submissionId
    });
    if (!result.ok) {
      setPending(false);
      setError(DEMO_FEEDBACK_SAVE_ERROR);
      return;
    }
    onDone();
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-xl px-4 py-6 text-right sm:py-8" data-testid="demo-feedback">
      <h1 className="text-2xl font-bold leading-snug text-[#001F3F] sm:text-3xl">איך היה לכם?</h1>
      <p className="mt-3 text-base leading-relaxed text-slate-700">
        נשמח לשמוע מה חשבתם על ההתנסות ב־<span dir="ltr">AnyNanny</span>.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">התשובות אנונימיות ואינן מקושרות לחשבון או לפרטים מזהים.</p>
      <div className="mt-6 space-y-6">
        <StarQuestion
          title="עד כמה תהליך המשמרת שהוצג בדמו היה ברור לכם?"
          low="כלל לא ברור"
          high="ברור מאוד"
          name="clarity"
          value={answers.clarity}
          onChange={(value) => setAnswers((current) => ({ ...current, clarity: value }))}
        />
        <StarQuestion
          title="עד כמה התהליך הרגיש לכם פשוט ונוח?"
          low="כלל לא פשוט"
          high="פשוט מאוד"
          name="simplicity"
          value={answers.simplicity}
          onChange={(value) => setAnswers((current) => ({ ...current, simplicity: value }))}
        />
        <ChoiceQuestion
          title="האם לדעתכם זה רעיון טוב שבסיום כל משמרת המשפחה תוכל לדרג את הבייביסיטרית ולכתוב עליה חוות דעת?"
          name="sitter-rating"
          value={answers.supportsSitter}
          onChange={(value) => setAnswers((current) => ({ ...current, supportsSitter: value }))}
        />
        <ChoiceQuestion
          title="האם לדעתכם זה רעיון טוב שבסיום כל משמרת הבייביסיטרית תוכל לדרג את המשפחה ולכתוב עליה חוות דעת?"
          name="parent-rating"
          value={answers.supportsParent}
          onChange={(value) => setAnswers((current) => ({ ...current, supportsParent: value }))}
        />
      </div>
      <div className="mt-8 space-y-3 rounded-2xl bg-white px-4 py-4 text-base leading-relaxed text-slate-700">
        <p className="font-bold text-[#001F3F]">תודה על שיתוף הפעולה! 💚</p>
        <p>המשוב שלכם עוזר לנו להמשיך לשפר את AnyNanny ולהעניק למשפחות ולבייביסיטריות חוויית שימוש טובה יותר.</p>
      </div>
      {error ? (
        <p role="alert" className="mt-4 whitespace-pre-line text-sm font-semibold text-rose-700" data-testid="demo-feedback-error">
          {error}
        </p>
      ) : null}
      <button type="button" className={`${PRIMARY_CLASS} mt-4`} data-testid="demo-feedback-submit" disabled={!ready || pending} onClick={() => void submit()}>
        סיום
      </button>
      <button
        type="button"
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full px-4 text-sm font-semibold text-slate-500 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F]"
        data-testid="demo-feedback-skip"
        onClick={onSkip}
      >
        דילוג על המשוב
      </button>
    </main>
  );
}

function StarQuestion({
  title,
  low,
  high,
  name,
  value,
  onChange
}: {
  title: string;
  low: string;
  high: string;
  name: string;
  value: number | null;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-bold leading-relaxed text-[#001F3F]">{title}</legend>
      <div className="flex justify-between gap-1" dir="rtl" role="radiogroup" aria-label={title}>
        {[1, 2, 3, 4, 5].map((star) => {
          const selected = value != null && star <= value;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} מתוך 5`}
              data-testid={`demo-${name}-star-${star}`}
              className="inline-flex h-12 w-12 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F]"
              onClick={() => onChange(star)}
            >
              <Star className={`h-9 w-9 ${selected ? "fill-amber-400 text-amber-400" : "fill-transparent text-slate-300"}`} aria-hidden />
            </button>
          );
        })}
      </div>
      <div className="flex justify-between gap-3 text-xs leading-snug text-slate-500">
        <span>{`1 = ${low}`}</span>
        <span>{`5 = ${high}`}</span>
      </div>
    </fieldset>
  );
}

function ChoiceQuestion({
  title,
  name,
  value,
  onChange
}: {
  title: string;
  name: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-bold leading-relaxed text-[#001F3F]">{title}</legend>
      <div className="grid grid-cols-2 gap-2">
        <ChoiceButton name={name} label="כן" selected={value === true} onClick={() => onChange(true)} />
        <ChoiceButton name={name} label="לא" selected={value === false} onClick={() => onChange(false)} />
      </div>
    </fieldset>
  );
}

function ChoiceButton({
  name,
  label,
  selected,
  onClick
}: {
  name: string;
  label: "כן" | "לא";
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-testid={`demo-${name}-${label === "כן" ? "yes" : "no"}`}
      className={`inline-flex min-h-12 items-center justify-center rounded-full px-4 text-base font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F] ${
        selected ? "bg-[#001F3F] text-white" : "border border-[#001F3F]/20 bg-white text-[#001F3F]"
      }`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}
