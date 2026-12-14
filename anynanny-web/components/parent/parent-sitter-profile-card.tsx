"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { ArrowRight, Calendar, ChevronDown, Star, User, Wallet } from "lucide-react";
import { ProfileImage } from "@/components/profile/profile-image";
import { GrantedSitterPhone } from "@/components/parent/granted-sitter-phone";
import { MaskedSitterPhone } from "@/components/parent/masked-sitter-phone";
import { INQUIRY_BODY_MAX, inquiryBodyError, type InquiryStatus } from "@/lib/inquiries/messages";
import type { PublicSitterReview } from "@/lib/sitter/sitter-profile";

export const PARENT_SITTER_PROFILE_CALENDAR_CLASS =
  "flex min-h-11 w-full items-center justify-center rounded-2xl border border-[#001F3F]/15 bg-[#FDFBF6] px-3 py-2.5 text-sm font-bold text-[#001F3F] transition hover:bg-white";

export type ParentSitterProfileCardModel = {
  displayName: string;
  avatarUrl: string | null;
  serialDisplay: string | null;
  hasPublishedRating: boolean;
  avgRating: number | null;
  ratingCount: number;
  ageLabel: string | null;
  experienceLabel: string;
  rateLabel: string;
  languagesLabel: string | null;
  workingCity: string;
  hasCar: boolean;
  preferredPaymentLabel: string | null;
  bio: string | null;
  reviews: PublicSitterReview[];
  /** Already-masked display text. Omit when the server has no masked value. */
  maskedPhone?: string | null;
  /** Full display number, only after the disclosure route granted it. */
  grantedPhone?: string | null;
};

type ParentSitterProfileCardProps = {
  model: ParentSitterProfileCardModel;
  backHref: string;
  backLabel: string;
  identityBadge: ReactNode;
  favorite: ReactNode;
  safety: ReactNode;
  calendar: ReactNode;
  paymentHeading: string;
  bookingBusy: boolean;
  onBook: () => void;
  bookingNotice?: ReactNode;
  inquiryStatus?: InquiryStatus | null;
  hasPendingBooking?: boolean;
  startWithInquiry?: boolean;
  onSubmitInquiry: (body: string) => Promise<{ ok: boolean; message: string }>;
};

function formatReviewDate(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  try {
    return new Date(t).toLocaleDateString("he-IL");
  } catch {
    return "";
  }
}

function ageValue(ageLabel: string | null): string {
  if (!ageLabel) return "לא צוין";
  const stripped = ageLabel.replace(/^גיל:\s*/, "").trim();
  return stripped || "לא צוין";
}

const ACTION_HELP_BUTTON_CLASS =
  "relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#001F3F]/25 bg-white text-[12px] font-bold leading-none text-[#001F3F]/55 transition hover:border-[#001F3F]/45 hover:text-[#001F3F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F]/30";

function ActionHelp({ text, align }: { text: string; align: "right" | "left" }) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        className={ACTION_HELP_BUTTON_CLASS}
        aria-label="מידע נוסף"
        aria-expanded={open}
        aria-controls={tooltipId}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        <span className="absolute -inset-2.5" aria-hidden />?
      </button>
      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          dir="rtl"
          className={`absolute top-[calc(100%+0.4rem)] z-20 block w-max max-w-[min(14rem,calc(100vw-2.5rem))] rounded-xl bg-[#001F3F] px-3 py-2 text-right text-xs font-medium leading-relaxed text-white shadow-lg ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}

function ProfileFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2" dir="rtl">
      <span className="shrink-0 text-xs font-semibold text-slate-500">{label}</span>
      <span className="min-w-0 break-words text-sm font-bold text-[#001F3F]">{value}</span>
    </div>
  );
}

export function ParentSitterProfileCard({
  model,
  backHref,
  backLabel,
  identityBadge,
  favorite,
  safety,
  calendar,
  paymentHeading,
  bookingBusy,
  onBook,
  bookingNotice = null,
  inquiryStatus = null,
  hasPendingBooking = false,
  startWithInquiry = false,
  onSubmitInquiry
}: ParentSitterProfileCardProps) {
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(startWithInquiry);
  const [inquiryBody, setInquiryBody] = useState("");
  const [inquiryMessage, setInquiryMessage] = useState<string | null>(null);
  const [inquiryBusy, setInquiryBusy] = useState(false);
  const writtenReviews = model.reviews.filter((review) => String(review.comment ?? "").trim().length > 0);

  return (
    <main className="mx-auto w-full min-w-0 max-w-md space-y-2 overflow-x-hidden bg-[#FDFBF6] px-2 pb-3 pt-2" dir="rtl">
      <div className="px-1">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[#001F3F] transition hover:opacity-80"
        >
          <ArrowRight className="h-4 w-4" />
          {backLabel}
        </Link>
      </div>

      <div className="min-w-0 space-y-2.5 rounded-3xl border border-navy-header/12 bg-white p-3 shadow-soft">
        <div className="flex items-end justify-between gap-2" dir="rtl">
          <ProfileImage
            src={model.avatarUrl}
            name={model.displayName}
            className="h-[9rem] w-[9rem] shrink-0 border border-slate-200 bg-slate-100 text-slate-400 shadow-sm"
            fallback={<User className="h-12 w-12" />}
          />
          <div className="flex w-max min-w-0 max-w-[calc(100%-9rem-0.5rem)] flex-col items-end gap-1 text-right">
            <h1 className="break-words text-xl font-bold leading-tight text-[#001F3F]">{model.displayName}</h1>
            {model.serialDisplay ? (
              <p className="break-all text-xs font-semibold text-violet-600">מזהה: {model.serialDisplay}</p>
            ) : null}
            {identityBadge}
            <div className="max-w-full [&>div]:w-auto [&_button]:max-w-full [&_button]:gap-1 [&_button]:whitespace-nowrap [&_button]:px-2 [&_button]:py-1 [&_button]:text-[13px]">{favorite}</div>
            {model.hasPublishedRating ? (
              <div className="inline-flex flex-row-reverse items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-900">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
                <span>{model.avgRating!.toFixed(1)}</span>
                <span className="font-medium text-amber-700">
                  · {model.ratingCount === 1 ? "דירוג אחד" : `${model.ratingCount} דירוגים`}
                </span>
              </div>
            ) : (
              <div className="inline-flex flex-row-reverse items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-500">
                <Star className="h-3.5 w-3.5 text-slate-300" aria-hidden />
                <span>טרם דורג</span>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1 border-t border-slate-100 pt-2">
          {model.grantedPhone ? (
            <GrantedSitterPhone phone={model.grantedPhone} />
          ) : (
            <MaskedSitterPhone
              variant="profile"
              maskedPhone={model.maskedPhone ?? null}
              phoneContext={{ inquiryStatus, hasPendingBooking }}
            />
          )}
          <ProfileFact label="גיל" value={ageValue(model.ageLabel)} />
          <ProfileFact label="ניסיון" value={model.experienceLabel} />
          <ProfileFact label="שפות" value={model.languagesLabel ?? "לא צוין"} />
          <ProfileFact label="אזור עבודה" value={model.workingCity} />
          <ProfileFact label="דרך הגעה" value={model.hasCar ? "עצמאית" : "תחבורה ציבורית"} />
          <ProfileFact label="תעריף שעתי" value={model.rateLabel} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              disabled={bookingBusy}
              aria-busy={bookingBusy}
              onClick={onBook}
              className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-[#001F3F] px-1.5 text-[13px] font-bold text-white shadow-[0_8px_20px_-10px_rgba(0,31,63,0.7)] transition hover:bg-[#002b5c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001F3F] active:scale-[0.99] disabled:opacity-70"
            >
              <Calendar className="h-4 w-4 shrink-0" aria-hidden />
              תיאום משמרת
            </button>
            <ActionHelp align="right" text="לבקש לשריין תאריך ושעות, בכפוף לאישור הבייביסיטרית" />
          </div>
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              aria-expanded={composerOpen}
              aria-controls="introductory-inquiry-composer"
              onClick={() => setComposerOpen(true)}
              className="flex min-h-11 min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-2xl border-2 border-[#C5A059] bg-[#FFF8E8] px-1.5 text-[13px] font-bold text-[#001F3F] transition hover:bg-[#FFF3D6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059] active:scale-[0.99]"
            >
              פניית היכרות
            </button>
            <ActionHelp align="left" text="להכיר ולשאול שאלות, בלי להזמין משמרת" />
          </div>
        </div>
        {inquiryStatus === "open" ? (
          <div className="space-y-1 rounded-xl border border-[#C5A059]/50 bg-[#FFF8E8] px-3 py-2 text-right" role="status">
            <p className="text-sm font-bold text-[#5C4314]">הפנייה נשלחה וממתינה לתשובה.</p>
            <p className="text-sm text-[#5C4314]">ניתן לעקוב אחר הפנייה ולבטל אותה באזור ההודעות.</p>
            <Link href="/parent/messages" className="inline-flex min-h-11 items-center text-sm font-bold text-[#001F3F] underline">
              מעבר להודעות
            </Link>
          </div>
        ) : composerOpen ? (
          <form
            id="introductory-inquiry-composer"
            className="space-y-2 rounded-xl border border-[#C5A059]/50 bg-[#FFF8E8] px-3 py-2 text-right"
            onSubmit={(event) => {
              event.preventDefault();
              const invalid = inquiryBodyError(inquiryBody);
              if (invalid) {
                setInquiryMessage(invalid);
                return;
              }
              setInquiryBusy(true);
              void onSubmitInquiry(inquiryBody.trim())
                .then((result) => {
                  setInquiryMessage(result.ok ? null : result.message);
                  if (result.ok) setInquiryBody("");
                })
                .finally(() => setInquiryBusy(false));
            }}
          >
            <label className="block text-sm font-bold text-[#5C4314]" htmlFor="introductory-inquiry-body">
              פניית היכרות
            </label>
            <textarea
              id="introductory-inquiry-body"
              value={inquiryBody}
              maxLength={INQUIRY_BODY_MAX}
              rows={4}
              onChange={(event) => setInquiryBody(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#001F3F]"
            />
            <button
              type="submit"
              disabled={inquiryBusy}
              className="min-h-11 w-full rounded-xl bg-[#001F3F] text-sm font-bold text-white disabled:opacity-70"
            >
              שליחת פנייה
            </button>
            {inquiryMessage ? (
              <p className="text-sm font-bold text-[#5C4314]" role="status">
                {inquiryMessage}
              </p>
            ) : null}
          </form>
        ) : null}
        {bookingNotice}

        <div className="space-y-1 border-t border-slate-100 pt-2 text-right">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm" dir="rtl">
            <Wallet className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
            <span className="font-semibold text-slate-600">{paymentHeading}</span>
            {model.preferredPaymentLabel ? (
              <span className="font-bold text-[#001F3F]">{model.preferredPaymentLabel}</span>
            ) : (
              <span className="font-medium italic text-slate-400">לא הוגדר</span>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 text-right">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">אודות</h2>
          <p className="mt-1 text-sm text-slate-700">{model.bio || "אין פירוט זמין"}</p>
        </div>

        <div className="border-t border-slate-100 pt-3 text-right">
          <button
            type="button"
            aria-expanded={reviewsOpen}
            aria-controls="sitter-profile-reviews"
            onClick={() => setReviewsOpen((open) => !open)}
            className="flex min-h-11 w-full items-center justify-between gap-2 text-right"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              חוות דעת ({writtenReviews.length})
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-400 transition ${reviewsOpen ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {reviewsOpen ? (
            <div id="sitter-profile-reviews" className="mt-2 space-y-2">
              {writtenReviews.length === 0 ? (
                <p className="text-sm text-slate-500">עדיין אין חוות דעת</p>
              ) : (
                <ul className="space-y-2.5">
                  {writtenReviews.map((review, idx) => (
                    <li
                      key={`${review.created_at}-${idx}`}
                      className="rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-2.5 text-right"
                    >
                      <div className="flex flex-row-reverse items-center justify-between gap-2">
                        <span className="inline-flex flex-row-reverse items-center gap-1 text-xs font-bold text-amber-900">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden />
                          {Number(review.rating).toFixed(0)}
                        </span>
                        {review.created_at ? (
                          <span className="text-[13px] tabular-nums text-slate-400">
                            {formatReviewDate(review.created_at)}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{review.comment}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-3">
          {safety}
          {calendar}
        </div>
      </div>
    </main>
  );
}
