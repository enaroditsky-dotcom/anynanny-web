"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { AuthRetryStatus } from "@/lib/auth/use-online-retry-nonce";
import {
  formatSitterLanguagesDisplay,
  type PublicSitterReview,
  type SitterProfilePublic
} from "@/lib/sitter/sitter-profile";
import {
  PARENT_SITTER_PROFILE_CALENDAR_CLASS,
  ParentSitterProfileCard
} from "@/components/parent/parent-sitter-profile-card";
import { publicSitterDisplayName, formatPublicSitterAgeLabel } from "@/lib/sitter/fetch-parent-sitter-profile";
import { BookShiftModal } from "@/components/parent/book-shift-modal";
import { VerifiedParentBookingBlockModal } from "@/components/parent/verified-parent-booking-block-modal";
import { ParentFavoriteSitterButton } from "@/components/parent/parent-favorite-sitter-button";
import { PARENT_SITTER_CALENDAR_BUTTON_LABEL } from "@/lib/favorites/parent-favorite-rules";
import { UserSafetyActions } from "@/components/safety/user-safety-actions";
import {
  VERIFIED_IDENTITY_LABEL,
  VerifiedUserBadge
} from "@/components/identity/verified-user-badge";
import {
  formatParentFacingPriceLabel,
  formatPublicExperienceLabel,
  formatPublicLanguagesLabel
} from "@/lib/sitter/public-search-card";
import { broadcastRadarHref } from "@/lib/broadcast/parent-active-broadcast";
import { requestedShiftFromSearchParams } from "@/lib/bookings/requested-shift";
import { preferredReceivingMethodLabel } from "@/lib/wallet/sitter-payout-methods";
import { fetchPendingBookingForParentSitter } from "@/lib/bookings/todays-linked-booking";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { isDirectBookingBlockedForUnverifiedParent } from "@/lib/trust/parent-booking-verified-gate";
import type { InquiryStatus } from "@/lib/inquiries/messages";

export default function ParentSitterProfileView() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const sitterId = typeof params?.sitterId === "string" ? params.sitterId : "";
  const { isLoading, signedIn, effectiveRole, user, authRetryExhausted, retryAuthentication } = useAuth();

  const [profile, setProfile] = useState<SitterProfilePublic | null>(null);
  const [reviews, setReviews] = useState<PublicSitterReview[]>([]);
  const [fetching, setFetching] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [verifiedParentBlockOpen, setVerifiedParentBlockOpen] = useState(false);
  const [bookingGateBusy, setBookingGateBusy] = useState(false);
  const [inquiryStatus, setInquiryStatus] = useState<InquiryStatus | null>(null);
  const [hasPendingBooking, setHasPendingBooking] = useState(false);
  const [grantedPhone, setGrantedPhone] = useState<string | null>(null);
  const [inquiryReload, setInquiryReload] = useState(0);
  const fromBroadcast = searchParams.get("from") === "broadcast";
  const broadcastAlertId = (searchParams.get("alertId") ?? "").trim();
  const broadcastCity = (searchParams.get("city") ?? "").trim();
  const broadcastType = (searchParams.get("type") ?? "sitter").trim() || "sitter";
  const backToBroadcast =
    fromBroadcast && broadcastAlertId.length > 0 && broadcastCity.length > 0
      ? broadcastRadarHref({
          id: broadcastAlertId,
          city: broadcastCity,
          service_type: broadcastType
        })
      : null;
  const resultsQuery = searchParams.toString();
  const backHref =
    backToBroadcast ??
    (resultsQuery && !fromBroadcast
      ? `/parent/search/results?${resultsQuery}`
      : "/parent/search/results");
  const backLabel = backToBroadcast ? "חזרה לשידור" : "חזרה לחיפוש";
  const bookingDraft = searchParams.get("intent") === "book" && searchParams.get("draft") === "1";
  const requestedShift = useMemo(
    () => (fromBroadcast || bookingDraft ? null : requestedShiftFromSearchParams(searchParams)),
    [fromBroadcast, bookingDraft, searchParams]
  );
  const draftShift = useMemo(
    () => (bookingDraft && !fromBroadcast ? requestedShiftFromSearchParams(searchParams) : null),
    [bookingDraft, fromBroadcast, searchParams]
  );
  const startWithInquiry = searchParams.get("intent") === "inquiry";
  const bookingIntentOpened = useRef(false);

  useEffect(() => {
    if (isLoading) return;
    if (!signedIn) {
      router.replace(`/auth/login?next=/parent/sitter/${sitterId}`);
      return;
    }
    if (effectiveRole === "sitter") {
      router.replace("/sitter/dashboard");
    }
  }, [isLoading, signedIn, effectiveRole, sitterId, router]);

  useEffect(() => {
    async function loadSitter() {
      if (!sitterId) return;

      try {
        const res = await fetch(`/api/parent/sitter/${encodeURIComponent(sitterId)}/public`, {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store"
        });
        const json = (await res.json().catch(() => ({}))) as {
          profile?: SitterProfilePublic | null;
          reviews?: PublicSitterReview[];
          error?: string;
        };

        if (!res.ok || !json.profile) {
          setErrorMsg(json.error || "הפרופיל אינו נמצא.");
          setProfile(null);
          setReviews([]);
        } else {
          setProfile(json.profile);
          setReviews(Array.isArray(json.reviews) ? json.reviews : []);
          setErrorMsg(null);
        }
      } catch {
        setErrorMsg("שגיאה בטעינת הפרופיל.");
        setProfile(null);
        setReviews([]);
      } finally {
        setFetching(false);
      }
    }

    if (signedIn && effectiveRole === "parent") {
      void loadSitter();
    }
  }, [sitterId, signedIn, effectiveRole]);

  useEffect(() => {
    if (!signedIn || effectiveRole !== "parent" || !sitterId) return;
    let cancelled = false;
    async function loadInquiryAccess() {
      const [inquiryRes, phoneRes] = await Promise.all([
        fetch(`/api/parent/inquiries?sitterId=${encodeURIComponent(sitterId)}`, {
          credentials: "same-origin",
          cache: "no-store"
        }),
        fetch(`/api/parent/sitter/${encodeURIComponent(sitterId)}/contact-phone`, {
          credentials: "same-origin",
          cache: "no-store"
        })
      ]);
      const inquiryJson = (await inquiryRes.json().catch(() => ({}))) as {
        inquiry?: { status?: InquiryStatus } | null;
      };
      const phoneJson = (await phoneRes.json().catch(() => ({}))) as { phone?: string | null };
      if (cancelled) return;
      const status = inquiryJson.inquiry?.status;
      setInquiryStatus(
        status === "open" ||
          status === "acknowledged" ||
          status === "declined" ||
          status === "cancelled" ||
          status === "expired"
          ? status
          : null
      );
      const supabase = getSupabaseBrowserClient();
      const pending =
        user?.id && supabase
          ? await fetchPendingBookingForParentSitter(supabase, user.id, sitterId)
          : null;
      if (cancelled) return;
      setHasPendingBooking(Boolean(pending));
      setGrantedPhone(typeof phoneJson.phone === "string" && phoneJson.phone.trim() ? phoneJson.phone : null);
    }
    void loadInquiryAccess();
    return () => {
      cancelled = true;
    };
  }, [sitterId, signedIn, effectiveRole, inquiryReload, user?.id]);

  const displayName =
    publicSitterDisplayName(profile) || profile?.nanny_serial || "בייביסיטר";
  const workingCity = profile?.working_cities?.[0] || "חיפה";
  const rateLabel = formatParentFacingPriceLabel({
    pricing_model: profile?.pricing_model,
    hourly_rate_nis: profile?.hourly_rate_nis,
    package_price_nis: profile?.package_price_nis
  });
  const experienceLabel = formatPublicExperienceLabel({
    isExpert: false,
    years_experience:
      profile?.years_experience != null && Number.isFinite(Number(profile.years_experience))
        ? Number(profile.years_experience)
        : null,
    certifications: profile?.certifications ?? null,
    service_types: profile?.service_types
  });
  const languagesLabel =
    formatPublicLanguagesLabel(profile?.languages) ||
    formatSitterLanguagesDisplay(profile?.languages) ||
    null;

  const serialNumber = profile?.nanny_serial;
  const serialRaw = serialNumber ? String(serialNumber).trim() : "";
  const serialDisplay = serialRaw
    ? /^AN-/i.test(serialRaw)
      ? serialRaw
      : /^\d+$/.test(serialRaw)
        ? `AN-${serialRaw}`
        : serialRaw
    : null;

  const avgRating =
    profile?.avg_rating != null && Number.isFinite(Number(profile.avg_rating))
      ? Number(profile.avg_rating)
      : null;
  const ratingCount =
    profile?.rating_count != null && Number.isFinite(Number(profile.rating_count))
      ? Math.max(0, Math.floor(Number(profile.rating_count)))
      : 0;
  const hasPublishedRating = avgRating != null && avgRating > 0 && ratingCount > 0;
  const writtenReviews = reviews.filter((r) => String(r.comment ?? "").trim().length > 0);
  const preferredPaymentLabel = preferredReceivingMethodLabel(profile?.payout_preferred_method);
  const ageLabel = formatPublicSitterAgeLabel(profile?.age_years);

  useEffect(() => {
    if (bookingIntentOpened.current) return;
    if (searchParams.get("intent") !== "book") return;
    if (!signedIn || effectiveRole !== "parent" || !sitterId || !profile) return;
    bookingIntentOpened.current = true;
    void openBookingOrVerifiedParentBlock();
  });

  async function openBookingOrVerifiedParentBlock() {
    if (bookingGateBusy || !sitterId) return;
    setBookingGateBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const blocked = supabase
        ? await isDirectBookingBlockedForUnverifiedParent(supabase, sitterId)
        : false;
      if (blocked) {
        setVerifiedParentBlockOpen(true);
        return;
      }
      setIsBookingModalOpen(true);
    } finally {
      setBookingGateBusy(false);
    }
  }

  const paymentHeading = "דרך קבלת תשלום מועדפת:";

  return (
    <>
      {profile && !fetching && !errorMsg ? (
        <ParentSitterProfileCard
          model={{
            displayName,
            avatarUrl: profile.avatar_url ?? null,
            serialDisplay,
            hasPublishedRating,
            avgRating,
            ratingCount,
            ageLabel,
            experienceLabel,
            rateLabel,
            languagesLabel,
            workingCity,
            hasCar: profile.has_car,
            preferredPaymentLabel,
            bio: profile.bio,
            reviews,
            maskedPhone: profile.masked_phone ?? null,
            grantedPhone
          }}
          backHref={backHref}
          backLabel={backLabel}
          identityBadge={
            profile.identity_verified ? (
              <VerifiedUserBadge size="sm" label={VERIFIED_IDENTITY_LABEL} />
            ) : null
          }
          favorite={<ParentFavoriteSitterButton sitterId={sitterId} />}
          safety={<UserSafetyActions targetUserId={sitterId} targetName={displayName} />}
          calendar={
            <Link
              href={`/parent/sitter/${encodeURIComponent(sitterId)}/calendar`}
              className={PARENT_SITTER_PROFILE_CALENDAR_CLASS}
            >
              {PARENT_SITTER_CALENDAR_BUTTON_LABEL}
            </Link>
          }
          paymentHeading={paymentHeading}
          bookingBusy={bookingGateBusy}
          inquiryStatus={inquiryStatus}
          hasPendingBooking={hasPendingBooking}
          startWithInquiry={startWithInquiry}
          onSubmitInquiry={async (body) => {
            const response = await fetch("/api/parent/inquiries", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sitterId, body })
            });
            const data = (await response.json().catch(() => ({}))) as { error?: string };
            if (!response.ok) {
              return { ok: false, message: data.error || "לא ניתן לשלוח את הפנייה." };
            }
            setInquiryStatus("open");
            setInquiryReload((value) => value + 1);
            return { ok: true, message: "" };
          }}
          onBook={() => void openBookingOrVerifiedParentBlock()}
        />
      ) : (
        <main className="mx-auto w-full min-w-0 max-w-md space-y-2 overflow-x-hidden bg-[#FDFBF6] px-2 pb-3 pt-2" dir="rtl">
          <div className="px-1">
            <Link
              href={backHref}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[#001F3F] transition hover:opacity-80"
            >
              {backLabel}
            </Link>
          </div>
          {authRetryExhausted && isLoading && !signedIn ? (
            <AuthRetryStatus exhausted onRetry={() => void retryAuthentication()} pending="טוען פרופיל…" />
          ) : fetching ? (
            <p className="text-right text-sm text-slate-600 px-1">טוען פרופיל…</p>
          ) : (
            <p className="text-right text-sm text-rose-700 px-1">{errorMsg}</p>
          )}
        </main>
      )}

      <VerifiedParentBookingBlockModal
        open={verifiedParentBlockOpen}
        sitterName={displayName}
        onClose={() => setVerifiedParentBlockOpen(false)}
      />
      <BookShiftModal
        open={isBookingModalOpen}
        sitterId={sitterId}
        sitterName={displayName}
        requestedShift={requestedShift}
        draftShift={draftShift}
        onClose={() => setIsBookingModalOpen(false)}
        onSuccess={() => {
          void fetch(`/api/parent/sitter/${encodeURIComponent(sitterId)}/contact-phone`, {
            credentials: "same-origin",
            cache: "no-store"
          })
            .then(async (res) => {
              const json = (await res.json().catch(() => ({}))) as { phone?: string | null };
              setGrantedPhone(typeof json.phone === "string" && json.phone.trim() ? json.phone : null);
            })
            .finally(() => {
              setIsBookingModalOpen(false);
            });
        }}
      />
    </>
  );
}
