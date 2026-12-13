"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleHelp, Megaphone } from "lucide-react";
import {
  SEARCH_BROADCAST_DESCRIPTION,
  SEARCH_BROADCAST_HELP,
  SEARCH_BROADCAST_TITLE,
  searchBroadcastButtonLabel
} from "@/lib/broadcast/search-broadcast";
import {
  SEARCH_BROADCAST_BACK_CTA,
  SEARCH_BROADCAST_DAILY_LIMIT,
  SEARCH_BROADCAST_RESULTS_ANCHOR,
  SEARCH_BROADCAST_VERIFICATION_FOLLOWUP,
  SEARCH_BROADCAST_VERIFICATION_TITLE,
  SEARCH_BROADCAST_VERIFY_CTA,
  searchBroadcastSentMessage,
  searchBroadcastVerificationBody,
  searchBroadcastVerificationHref
} from "@/lib/broadcast/search-broadcast-rules";
import type { ParentSearchFilters } from "@/lib/sitter/parent-search-filters";

type BroadcastResponse = {
  recipientCount?: unknown;
  excludedVerifiedParentCount?: unknown;
  broadcastId?: unknown;
  error?: unknown;
  reason?: unknown;
};

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

export function SearchBroadcastCard({
  filters,
  returnPath,
  onSent
}: {
  filters: ParentSearchFilters;
  returnPath: string;
  onSent: (recipientCount: number) => void | number | Promise<void | number>;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [excludedCount, setExcludedCount] = useState(0);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [dailyLimit, setDailyLimit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [broadcastId, setBroadcastId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const requestKey = JSON.stringify(filters);

  useEffect(() => {
    let cancelled = false;
    idempotencyKeyRef.current = null;
    setCount(null);
    setExcludedCount(0);
    setPreviewError(null);
    setSubmitError(null);
    setSuccess(null);
    setDailyLimit(false);
    setConfirming(false);
    setBroadcastId(null);

    void (async () => {
      try {
        const response = await fetch("/api/parent/search-broadcast/preview", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filters: JSON.parse(requestKey) as ParentSearchFilters })
        });
        const json = (await response.json().catch(() => null)) as BroadcastResponse | null;
        if (cancelled) return;
        const recipientCount = readCount(json?.recipientCount);
        const excluded = readCount(json?.excludedVerifiedParentCount) ?? 0;
        if (json?.reason === "daily_limit") {
          setDailyLimit(true);
          setCount(recipientCount);
          setExcludedCount(excluded);
          setPreviewError(
            typeof json.error === "string"
              ? json.error
              : `אפשר לשלוח עד ${SEARCH_BROADCAST_DAILY_LIMIT} פניות לכולם ביום.`
          );
          return;
        }
        if (!response.ok || recipientCount == null) {
          setPreviewError(
            typeof json?.error === "string"
              ? json.error
              : "לא ניתן לבדוק כמה בייביסיטריות יקבלו את הפנייה."
          );
          setCount(null);
          return;
        }
        setCount(recipientCount);
        setExcludedCount(excluded);
      } catch {
        if (!cancelled) {
          setPreviewError("לא ניתן לבדוק כמה בייביסיטריות יקבלו את הפנייה.");
          setCount(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  async function send() {
    if (submitting || dailyLimit || count == null || count < 1) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    if (!idempotencyKeyRef.current) idempotencyKeyRef.current = crypto.randomUUID();
    const idempotencyKey = idempotencyKeyRef.current;
    setSubmitting(true);
    setSubmitError(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/parent/search-broadcast", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filters, idempotencyKey })
      });
      const json = (await response.json().catch(() => null)) as BroadcastResponse | null;
      const recipientCount = readCount(json?.recipientCount);
      const excluded = readCount(json?.excludedVerifiedParentCount);
      const reason = typeof json?.reason === "string" ? json.reason : null;
      if (reason === "verification_required") {
        idempotencyKeyRef.current = null;
        setCount(0);
        setExcludedCount(excluded ?? 0);
        setSuccess(null);
        return;
      }
      if (reason === "daily_limit") {
        idempotencyKeyRef.current = null;
        setDailyLimit(true);
        setSubmitError(
          typeof json?.error === "string"
            ? json.error
            : `אפשר לשלוח עד ${SEARCH_BROADCAST_DAILY_LIMIT} פניות לכולם ביום.`
        );
        if (excluded != null) setExcludedCount(excluded);
        return;
      }
      if (!response.ok || recipientCount == null) {
        if (reason === "no_recipients" || reason === "invalid") idempotencyKeyRef.current = null;
        setSubmitError(typeof json?.error === "string" ? json.error : "לא ניתן לשלוח את הפנייה.");
        return;
      }
      idempotencyKeyRef.current = null;
      setCount(recipientCount);
      if (excluded != null) setExcludedCount(excluded);
      const revealed = await onSent(recipientCount);
      const revealedCount = typeof revealed === "number" && revealed > 0 ? revealed : 0;
      setBroadcastId(typeof json?.broadcastId === "string" ? json.broadcastId : null);
      setConfirming(false);
      setSuccess(searchBroadcastSentMessage(recipientCount, revealedCount));
    } catch {
      setSubmitError("לא ניתן לשלוח את הפנייה.");
    } finally {
      setSubmitting(false);
    }
  }

  const showVerification = excludedCount > 0 && (success != null || count === 0);
  const ready = count != null && count > 0 && !submitting && !dailyLimit;

  return (
    <article
      data-search-broadcast-card
      className="rounded-2xl border border-[#00A86B]/30 bg-white p-3 text-right shadow-soft"
      dir="rtl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A86B]/10 text-[#00A86B]">
            <Megaphone className="h-5 w-5" aria-hidden />
          </span>
          <h2 className="text-base font-bold text-[#001F3F]">{SEARCH_BROADCAST_TITLE}</h2>
        </div>
        <button
          type="button"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#001F3F]/15 text-[#001F3F]"
          aria-label="הסבר על שלח לכולם"
          aria-expanded={helpOpen}
          aria-controls="search-broadcast-help"
          onClick={() => setHelpOpen((open) => !open)}
        >
          <CircleHelp className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">{SEARCH_BROADCAST_DESCRIPTION}</p>
      {helpOpen ? (
        <p
          id="search-broadcast-help"
          className="mt-2 rounded-xl bg-[#FDFBF6] px-3 py-2 text-sm leading-relaxed text-[#001F3F]"
        >
          {SEARCH_BROADCAST_HELP}
        </p>
      ) : null}
      {previewError ? <p className="mt-2 text-sm text-rose-800">{previewError}</p> : null}
      {count === 0 && excludedCount === 0 ? (
        <p className="mt-3 text-sm text-slate-600">אין בייביסיטריות שאפשר לפנות אליהן לפי החיפוש הזה.</p>
      ) : null}
      {count != null && count > 0 && !dailyLimit && !confirming ? (
        <button
          type="button"
          data-search-broadcast-send
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#00A86B] px-3 py-2 text-sm font-bold text-white disabled:opacity-60"
          disabled={!ready}
          onClick={() => void send()}
        >
          {searchBroadcastButtonLabel(count)}
        </button>
      ) : confirming && count != null ? (
        <div className="mt-3 space-y-2" data-search-broadcast-confirm>
          <p className="text-sm text-[#001F3F]">לשלוח את הפנייה ל-{count} בייביסיטריות?</p>
          <button
            type="button"
            data-search-broadcast-confirm-send
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#00A86B] px-3 py-2 text-sm font-bold text-white disabled:opacity-60"
            disabled={submitting}
            onClick={() => void send()}
          >
            {submitting ? "שולחים…" : "אישור שליחה"}
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 px-3 py-2 text-sm font-semibold text-[#001F3F]"
            disabled={submitting}
            onClick={() => setConfirming(false)}
          >
            ביטול
          </button>
        </div>
      ) : count == null && !previewError ? (
        <p className="mt-3 text-sm text-slate-600">בודקים כמה בייביסיטריות יקבלו את הפנייה…</p>
      ) : null}
      {submitError ? <p className="mt-2 text-sm text-rose-800">{submitError}</p> : null}
      {success ? (
        <div className="mt-2 space-y-2">
          <p className="text-sm text-[#067A4C]" role="status" data-search-broadcast-summary>
            {success}
          </p>
          {broadcastId ? (
            <button
              type="button"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 px-3 py-2 text-sm font-semibold text-[#001F3F] disabled:opacity-60"
              disabled={cancelling}
              onClick={() => {
                setCancelling(true);
                void fetch("/api/parent/search-broadcast/cancel", {
                  method: "POST",
                  credentials: "same-origin",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ broadcastId })
                }).finally(() => {
                  setBroadcastId(null);
                  setCancelling(false);
                });
              }}
            >
              {cancelling ? "מבטלים…" : "ביטול הפנייה"}
            </button>
          ) : null}
        </div>
      ) : null}
      {showVerification ? (
        <div className="mt-3 space-y-2 rounded-xl bg-[#FDFBF6] px-3 py-3" data-search-broadcast-verification>
          <p className="text-sm font-bold text-[#001F3F]">{SEARCH_BROADCAST_VERIFICATION_TITLE}</p>
          <p className="text-sm leading-relaxed text-slate-700">{searchBroadcastVerificationBody(excludedCount)}</p>
          <p className="text-sm leading-relaxed text-slate-700">{SEARCH_BROADCAST_VERIFICATION_FOLLOWUP}</p>
          <Link
            href={searchBroadcastVerificationHref(returnPath)}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#001F3F] px-3 py-2 text-sm font-bold text-white"
          >
            {SEARCH_BROADCAST_VERIFY_CTA}
          </Link>
          <button
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 px-3 py-2 text-sm font-semibold text-[#001F3F]"
            onClick={() => {
              document.getElementById(SEARCH_BROADCAST_RESULTS_ANCHOR)?.scrollIntoView({
                behavior: "smooth",
                block: "start"
              });
            }}
          >
            {SEARCH_BROADCAST_BACK_CTA}
          </button>
        </div>
      ) : null}
    </article>
  );
}
