"use client";

import { useEffect, useState } from "react";
import { Calendar, Clock, X } from "lucide-react";
import {
  SEARCH_BROADCAST_BOOKING_ACTION,
  SEARCH_BROADCAST_INQUIRY_ACTION,
  SEARCH_BROADCAST_INTEREST_BODY,
  SEARCH_BROADCAST_INTEREST_CLOSED,
  SEARCH_BROADCAST_INTEREST_TITLE,
  SEARCH_BROADCAST_PROFILE_ACTION,
  searchBroadcastResponseAvailabilityCurrent,
  searchBroadcastResponseBookingHref,
  searchBroadcastResponseInquiryHref,
  searchBroadcastResponseProfileHref,
  searchBroadcastResponseSchedule,
  searchBroadcastResponseSitterId
} from "@/lib/broadcast/search-broadcast";
import type { CanonicalNotificationPayload } from "@/lib/notifications/kinds";
import { pickProfilePublicId } from "@/lib/public/sequential-display-id";
import { publicSitterDisplayName } from "@/lib/sitter/fetch-parent-sitter-profile";
import { formatParentFacingPriceLabel } from "@/lib/sitter/public-search-card";
import type { SitterProfilePublic } from "@/lib/sitter/sitter-profile";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const ACTION_CLASS =
  "inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#001F3F] px-3 text-sm font-bold text-white transition hover:bg-[#002b5c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001F3F]";

export type SearchBroadcastInterestPreview = {
  name: string;
  serial: string | null;
  city: string | null;
  rate: string | null;
  availabilityCurrent: boolean;
};

export function SearchBroadcastInterestNotice({
  payload,
  onDismiss,
  onNavigate,
  preview,
  embedded = false
}: {
  payload: CanonicalNotificationPayload;
  onDismiss: () => void;
  onNavigate: (href: string) => void;
  preview?: SearchBroadcastInterestPreview;
  /** Dashboard list. The close control belongs to the notification popup. */
  embedded?: boolean;
}) {
  const sitterId = searchBroadcastResponseSitterId(payload);
  const schedule = searchBroadcastResponseSchedule(payload);
  const [availabilityCurrent, setAvailabilityCurrent] = useState<boolean | null>(
    preview ? preview.availabilityCurrent : null
  );
  const [profileFacts, setProfileFacts] = useState<{
    name: string | null;
    serial: string | null;
    city: string | null;
    rate: string | null;
  } | null>(
    preview
      ? { name: preview.name, serial: preview.serial, city: preview.city, rate: preview.rate }
      : null
  );

  useEffect(() => {
    if (preview || !sitterId) return;
    let cancelled = false;
    const broadcastId = String(payload.broadcast_id ?? "").trim();
    const supabase = getSupabaseBrowserClient();
    if (supabase && broadcastId) {
      void supabase
        .from("search_broadcasts")
        .select("expires_at")
        .eq("id", broadcastId)
        .maybeSingle()
        .then(({ data }) => {
          if (cancelled) return;
          const expiresAt = data && typeof data.expires_at === "string" ? data.expires_at : null;
          setAvailabilityCurrent(searchBroadcastResponseAvailabilityCurrent(expiresAt));
        });
    } else if (!cancelled) {
      setAvailabilityCurrent(false);
    }

    void fetch(`/api/parent/sitter/${encodeURIComponent(sitterId)}/public`, {
      credentials: "same-origin",
      cache: "no-store"
    })
      .then(async (response) => {
        const json = (await response.json().catch(() => ({}))) as { profile?: SitterProfilePublic | null };
        if (!response.ok || !json.profile || cancelled) return;
        const profile = json.profile;
        const city = profile.working_cities?.[0]?.trim() || null;
        const rate = formatParentFacingPriceLabel({
          pricing_model: profile.pricing_model,
          hourly_rate_nis: profile.hourly_rate_nis,
          package_price_nis: profile.package_price_nis
        });
        setProfileFacts({
          name: publicSitterDisplayName(profile),
          serial: pickProfilePublicId(profile, "sitter"),
          city,
          rate: rate.includes("₪") ? rate : null
        });
      })
      .catch(() => {
        if (!cancelled) setProfileFacts(null);
      });

    return () => {
      cancelled = true;
    };
  }, [preview, payload.broadcast_id, sitterId]);

  const showSchedule = availabilityCurrent === true && schedule != null;
  const inquiryHref = sitterId ? searchBroadcastResponseInquiryHref(sitterId) : null;
  const bookingHref = sitterId
    ? searchBroadcastResponseBookingHref(sitterId, schedule, availabilityCurrent === true)
    : null;
  const profileHref = sitterId ? searchBroadcastResponseProfileHref(sitterId) : null;

  return (
    <article
      role="status"
      data-search-broadcast-interest
      className="pointer-events-auto rounded-2xl border border-emerald-300 bg-emerald-50 p-2.5 text-right text-[#001F3F] shadow-md"
      dir="rtl"
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold leading-snug">{SEARCH_BROADCAST_INTEREST_TITLE}</h2>
          <p className="mt-1 text-[12px] leading-snug text-current/80">{SEARCH_BROADCAST_INTEREST_BODY}</p>
          {profileFacts?.name ? <p className="mt-1.5 text-[13px] font-bold leading-snug">{profileFacts.name}</p> : null}
          {profileFacts?.serial ? (
            <p className="text-[12px] font-medium leading-snug">מספר סידורי {profileFacts.serial}</p>
          ) : null}
          {showSchedule ? (
            <ul className="mt-1 space-y-0.5">
              <li className="flex items-center gap-1.5 text-[12px] font-medium">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>{schedule.dateLabel}</span>
              </li>
              <li className="flex items-center gap-1.5 text-[12px] font-medium tabular-nums">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>
                  {schedule.start}–{schedule.end}
                </span>
              </li>
            </ul>
          ) : availabilityCurrent === false ? (
            <p className="mt-1.5 text-[11px] leading-snug text-current/70">{SEARCH_BROADCAST_INTEREST_CLOSED}</p>
          ) : null}
          {profileFacts?.city || profileFacts?.rate ? (
            <p className="mt-1 text-[12px] leading-snug text-current/80">
              {[profileFacts.city, profileFacts.rate].filter(Boolean).join(" · ")}
            </p>
          ) : null}
          {inquiryHref && bookingHref ? (
            <div className="mt-2 grid gap-1.5">
              <button type="button" className={ACTION_CLASS} onClick={() => onNavigate(inquiryHref)}>
                {SEARCH_BROADCAST_INQUIRY_ACTION}
              </button>
              <button type="button" className={ACTION_CLASS} onClick={() => onNavigate(bookingHref)}>
                {SEARCH_BROADCAST_BOOKING_ACTION}
              </button>
            </div>
          ) : null}
          {profileHref ? (
            <button
              type="button"
              className="mt-1 inline-flex min-h-11 w-full items-center justify-center text-[13px] font-bold text-[#001F3F] underline"
              onClick={() => onNavigate(profileHref)}
            >
              {SEARCH_BROADCAST_PROFILE_ACTION}
            </button>
          ) : null}
        </div>
        {embedded ? null : (
          <button
            type="button"
            aria-label="סגור"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-current/70 transition hover:bg-white/70"
            onClick={onDismiss}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </article>
  );
}
