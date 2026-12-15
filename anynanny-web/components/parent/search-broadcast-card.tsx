"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CircleHelp, Megaphone } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  SEARCH_BROADCAST_DESCRIPTION,
  SEARCH_BROADCAST_HELP,
  SEARCH_BROADCAST_SENT_TITLE,
  SEARCH_BROADCAST_TITLE
} from "@/lib/broadcast/search-broadcast";
import {
  fetchParentActiveSearchBroadcasts,
  PARENT_ACTIVE_SEARCH_BROADCASTS_ANCHOR
} from "@/lib/broadcast/parent-active-search-broadcast";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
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
import { AUTH_MODAL_CENTER_WRAP, AUTH_MODAL_OVERLAY_SCROLL } from "@/lib/ui/auth-modal-overlay";
import type { ParentSearchFilters } from "@/lib/sitter/parent-search-filters";

type BroadcastResponse = {
  recipientCount?: unknown;
  excludedVerifiedParentCount?: unknown;
  broadcastId?: unknown;
  error?: unknown;
  reason?: unknown;
};

type StatusDialog = {
  type: "status";
  title: string;
  body: string;
  verification: boolean;
  success: boolean;
};

type DialogState = null | { type: "help" } | { type: "confirm" } | StatusDialog;

export type SearchBroadcastPreviewFixture = {
  recipientCount: number;
  excludedVerifiedParentCount?: number;
  activeBroadcastCount?: number;
};

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function BroadcastDialog({
  titleId,
  title,
  onClose,
  children
}: {
  titleId: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={`fixed inset-0 z-[140] ${AUTH_MODAL_OVERLAY_SCROLL} bg-black/50`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      dir="rtl"
      onClick={onClose}
    >
      <div className={AUTH_MODAL_CENTER_WRAP}>
        <div
          className="my-auto w-full max-w-sm rounded-3xl border border-navy-header/12 bg-white p-4 text-right shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id={titleId} className="text-base font-bold leading-snug text-[#001F3F]">
            {title}
          </h2>
          {children}
        </div>
      </div>
    </div>
  );
}

export function SearchBroadcastCard({
  filters,
  returnPath,
  fixture = null
}: {
  filters: ParentSearchFilters;
  returnPath: string;
  /** Local visual preview only. Never used by the live search results page. */
  fixture?: SearchBroadcastPreviewFixture | null;
}) {
  const titleId = useId();
  const { user } = useAuth();
  const parentId = fixture ? null : user?.id ?? null;
  const [dialog, setDialog] = useState<DialogState>(null);
  const [count, setCount] = useState<number | null>(fixture ? fixture.recipientCount : null);
  const [excludedCount, setExcludedCount] = useState(fixture?.excludedVerifiedParentCount ?? 0);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [dailyLimit, setDailyLimit] = useState(false);
  const [previewReady, setPreviewReady] = useState(fixture != null);
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [broadcastId, setBroadcastId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [activeBroadcastCount, setActiveBroadcastCount] = useState(fixture?.activeBroadcastCount ?? 0);
  const [mounted, setMounted] = useState(false);
  const waitingForPreview = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const requestKey = JSON.stringify(filters);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (fixture) return;
    let cancelled = false;
    idempotencyKeyRef.current = null;
    waitingForPreview.current = false;
    setCount(null);
    setExcludedCount(0);
    setPreviewError(null);
    setDailyLimit(false);
    setPreviewReady(false);
    setConfirming(false);
    setBroadcastId(null);
    setDialog(null);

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
          setPreviewReady(true);
          return;
        }
        if (!response.ok || recipientCount == null) {
          setPreviewError(
            typeof json?.error === "string"
              ? json.error
              : "לא ניתן לבדוק כמה בייביסיטריות יקבלו את הפנייה."
          );
          setCount(null);
          setPreviewReady(true);
          return;
        }
        setCount(recipientCount);
        setExcludedCount(excluded);
        setPreviewReady(true);
      } catch {
        if (!cancelled) {
          setPreviewError("לא ניתן לבדוק כמה בייביסיטריות יקבלו את הפנייה.");
          setCount(null);
          setPreviewReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fixture, requestKey]);

  const refreshActiveBroadcasts = useCallback(async () => {
    if (fixture) {
      setActiveBroadcastCount(fixture.activeBroadcastCount ?? 0);
      return;
    }
    if (!parentId) {
      setActiveBroadcastCount(0);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const loaded = await fetchParentActiveSearchBroadcasts(supabase, parentId);
    if (!loaded.error) setActiveBroadcastCount(loaded.broadcasts.length);
  }, [fixture, parentId]);

  useEffect(() => {
    void refreshActiveBroadcasts();
  }, [refreshActiveBroadcasts]);

  useEffect(() => {
    if (fixture) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshActiveBroadcasts();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [fixture, refreshActiveBroadcasts]);

  function closeDialog() {
    if (submitting || cancelling) return;
    waitingForPreview.current = false;
    setConfirming(false);
    setConfirmingCancel(false);
    setDialog(null);
  }

  const presentPreviewOutcome = useCallback(() => {
    waitingForPreview.current = false;
    if (dailyLimit) {
      setDialog({
        type: "status",
        title: "הגעת למכסה היומית",
        body:
          previewError ??
          `אפשר לשלוח עד ${SEARCH_BROADCAST_DAILY_LIMIT} פניות לכולם ביום. פניות אישיות ובקשות משמרת נשארות זמינות.`,
        verification: false,
        success: false
      });
      return;
    }
    if (previewError || count == null) {
      setDialog({
        type: "status",
        title: "לא ניתן לשלוח",
        body: previewError ?? "לא ניתן לשלוח את הפנייה כרגע.",
        verification: false,
        success: false
      });
      return;
    }
    if (count === 0 && excludedCount > 0) {
      setDialog({
        type: "status",
        title: SEARCH_BROADCAST_VERIFICATION_TITLE,
        body: searchBroadcastVerificationBody(excludedCount),
        verification: true,
        success: false
      });
      return;
    }
    if (count < 1) {
      setDialog({
        type: "status",
        title: "אין נמענות",
        body: "אין בייביסיטריות שאפשר לפנות אליהן לפי החיפוש הזה.",
        verification: false,
        success: false
      });
      return;
    }
    setConfirming(true);
    setDialog({ type: "confirm" });
  }, [count, dailyLimit, excludedCount, previewError]);

  useEffect(() => {
    if (!waitingForPreview.current || !previewReady) return;
    presentPreviewOutcome();
  }, [previewReady, presentPreviewOutcome]);

  function requestSend() {
    if (submitting || cancelling) return;
    if (!previewReady) {
      waitingForPreview.current = true;
      setDialog({
        type: "status",
        title: "בודקים",
        body: "בודקים כמה בייביסיטריות יקבלו את הפנייה…",
        verification: false,
        success: false
      });
      return;
    }
    presentPreviewOutcome();
  }

  async function send() {
    if (submitting || dailyLimit || count == null || count < 1 || !confirming) return;
    if (fixture) {
      setBroadcastId("preview-only");
      setConfirming(false);
      setConfirmingCancel(false);
      setActiveBroadcastCount((current) => current + 1);
      setDialog({
        type: "status",
        title: SEARCH_BROADCAST_SENT_TITLE,
        body: searchBroadcastSentMessage(count),
        verification: excludedCount > 0,
        success: true
      });
      return;
    }
    if (!idempotencyKeyRef.current) idempotencyKeyRef.current = crypto.randomUUID();
    const idempotencyKey = idempotencyKeyRef.current;
    setSubmitting(true);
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
        setConfirming(false);
        setDialog({
          type: "status",
          title: SEARCH_BROADCAST_VERIFICATION_TITLE,
          body: searchBroadcastVerificationBody(excluded ?? 0),
          verification: true,
          success: false
        });
        return;
      }
      if (reason === "daily_limit") {
        idempotencyKeyRef.current = null;
        setDailyLimit(true);
        setConfirming(false);
        if (excluded != null) setExcludedCount(excluded);
        setDialog({
          type: "status",
          title: "הגעת למכסה היומית",
          body:
            typeof json?.error === "string"
              ? json.error
              : `אפשר לשלוח עד ${SEARCH_BROADCAST_DAILY_LIMIT} פניות לכולם ביום. פניות אישיות ובקשות משמרת נשארות זמינות.`,
          verification: false,
          success: false
        });
        return;
      }
      if (!response.ok || recipientCount == null) {
        if (reason === "no_recipients" || reason === "invalid") idempotencyKeyRef.current = null;
        setConfirming(false);
        setDialog({
          type: "status",
          title: "לא ניתן לשלוח",
          body: typeof json?.error === "string" ? json.error : "לא ניתן לשלוח את הפנייה.",
          verification: false,
          success: false
        });
        return;
      }
      idempotencyKeyRef.current = null;
      setCount(recipientCount);
      if (excluded != null) setExcludedCount(excluded);
      setBroadcastId(typeof json?.broadcastId === "string" ? json.broadcastId : null);
      setConfirming(false);
      setConfirmingCancel(false);
      void refreshActiveBroadcasts();
      setDialog({
        type: "status",
        title: SEARCH_BROADCAST_SENT_TITLE,
        body: searchBroadcastSentMessage(recipientCount),
        verification: (excluded ?? excludedCount) > 0,
        success: true
      });
    } catch {
      setConfirming(false);
      setDialog({
        type: "status",
        title: "לא ניתן לשלוח",
        body: "לא ניתן לשלוח את הפנייה.",
        verification: false,
        success: false
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelBroadcast() {
    if (!broadcastId || cancelling) return;
    if (fixture || broadcastId === "preview-only") {
      setBroadcastId(null);
      setConfirmingCancel(false);
      setActiveBroadcastCount((current) => Math.max(0, current - 1));
      setDialog({
        type: "status",
        title: "הפנייה בוטלה",
        body: "הפנייה מחיפוש בוטלה. אין צורך להגיב.",
        verification: false,
        success: false
      });
      return;
    }
    setCancelling(true);
    try {
      const response = await fetch("/api/parent/search-broadcast/cancel", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ broadcastId })
      });
      if (!response.ok) {
        setDialog({
          type: "status",
          title: "לא ניתן לבטל",
          body: "לא ניתן לבטל את הפנייה כרגע.",
          verification: false,
          success: true
        });
        return;
      }
      setBroadcastId(null);
      setConfirmingCancel(false);
      void refreshActiveBroadcasts();
      setDialog({
        type: "status",
        title: "הפנייה בוטלה",
        body: "הפנייה מחיפוש בוטלה. אין צורך להגיב.",
        verification: false,
        success: false
      });
    } catch {
      setDialog({
        type: "status",
        title: "לא ניתן לבטל",
        body: "לא ניתן לבטל את הפנייה כרגע.",
        verification: false,
        success: true
      });
    } finally {
      setCancelling(false);
    }
  }

  const dialogNode =
    mounted && dialog
      ? createPortal(
          dialog.type === "help" ? (
            <BroadcastDialog titleId={titleId} title={SEARCH_BROADCAST_TITLE} onClose={closeDialog}>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{SEARCH_BROADCAST_DESCRIPTION}</p>
              <p id="search-broadcast-help" className="mt-2 text-sm leading-relaxed text-slate-700">
                {SEARCH_BROADCAST_HELP}
              </p>
              <button
                type="button"
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 text-sm font-semibold text-[#001F3F]"
                onClick={closeDialog}
              >
                סגירה
              </button>
            </BroadcastDialog>
          ) : dialog.type === "confirm" && count != null ? (
            <BroadcastDialog titleId={titleId} title={SEARCH_BROADCAST_TITLE} onClose={closeDialog}>
              <div className="mt-2 space-y-2" data-search-broadcast-confirm>
                <p className="text-sm leading-relaxed text-[#001F3F]">לשלוח את הפנייה ל-{count} בייביסיטריות?</p>
                <button
                  type="button"
                  data-search-broadcast-confirm-send
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#001F3F] px-3 text-sm font-bold text-white disabled:opacity-60"
                  disabled={submitting}
                  onClick={() => void send()}
                >
                  {submitting ? "שולחים…" : "אישור שליחה"}
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 text-sm font-semibold text-[#001F3F]"
                  disabled={submitting}
                  onClick={closeDialog}
                >
                  ביטול
                </button>
              </div>
            </BroadcastDialog>
          ) : dialog.type === "status" ? (
            <BroadcastDialog titleId={titleId} title={dialog.title} onClose={closeDialog}>
              <p className="mt-2 text-sm leading-relaxed text-slate-700" role="status" data-search-broadcast-summary>
                {dialog.body}
              </p>
              {dialog.verification ? (
                <div className="mt-3 space-y-2" data-search-broadcast-verification>
                  {dialog.success ? (
                    <p className="text-sm leading-relaxed text-slate-700">
                      {searchBroadcastVerificationBody(excludedCount)}
                    </p>
                  ) : null}
                  <p className="text-sm leading-relaxed text-slate-700">{SEARCH_BROADCAST_VERIFICATION_FOLLOWUP}</p>
                  {dialog.success ? null : (
                    <>
                      <Link
                        href={searchBroadcastVerificationHref(returnPath)}
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#001F3F] px-3 text-sm font-bold text-white"
                      >
                        {SEARCH_BROADCAST_VERIFY_CTA}
                      </Link>
                      <button
                        type="button"
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 text-sm font-semibold text-[#001F3F]"
                        onClick={() => {
                          closeDialog();
                          document.getElementById(SEARCH_BROADCAST_RESULTS_ANCHOR)?.scrollIntoView({
                            behavior: "smooth",
                            block: "start"
                          });
                        }}
                      >
                        {SEARCH_BROADCAST_BACK_CTA}
                      </button>
                    </>
                  )}
                </div>
              ) : null}
              {dialog.success && broadcastId ? (
                <>
                  <Link
                    href={`/parent/dashboard#${PARENT_ACTIVE_SEARCH_BROADCASTS_ANCHOR}`}
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#001F3F] px-3 text-sm font-bold text-white"
                  >
                    ניהול הפניות הפעילות
                  </Link>
                  {confirmingCancel ? (
                    <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 p-2 text-sm leading-snug text-[#001F3F]">
                      <p>לבטל את הפנייה? הבייביסיטריות יקבלו הודעה שאין צורך להגיב.</p>
                      <button
                        type="button"
                        className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 text-sm font-semibold disabled:opacity-60"
                        disabled={cancelling}
                        onClick={() => void cancelBroadcast()}
                      >
                        {cancelling ? "מבטלים…" : "אישור הביטול"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 text-sm font-semibold text-[#001F3F]"
                      onClick={() => setConfirmingCancel(true)}
                    >
                      ביטול הפנייה
                    </button>
                  )}
                </>
              ) : null}
              <button
                type="button"
                className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#001F3F]/20 text-sm font-semibold text-[#001F3F]"
                onClick={closeDialog}
              >
                סגירה
              </button>
            </BroadcastDialog>
          ) : null,
          document.body
        )
      : null;

  return (
    <>
      <div className="flex items-center justify-start gap-1.5" dir="rtl">
        <button
          type="button"
          data-search-broadcast-send
          className="inline-flex min-h-11 w-auto items-center gap-2 rounded-xl bg-[#001F3F] px-4 text-sm font-bold text-white shadow-soft active:scale-[0.99] disabled:opacity-60"
          disabled={submitting}
          onClick={requestSend}
        >
          <Megaphone className="h-4 w-4 text-white" aria-hidden />
          {SEARCH_BROADCAST_TITLE}
        </button>
        {activeBroadcastCount > 0 ? (
          <Link
            href={`/parent/dashboard#${PARENT_ACTIVE_SEARCH_BROADCASTS_ANCHOR}`}
            data-active-search-broadcasts
            className="inline-flex min-h-11 items-center rounded-xl border border-[#001F3F] bg-white px-3 text-sm font-bold text-[#001F3F]"
          >
            פניות פעילות ({activeBroadcastCount})
          </Link>
        ) : null}
        <button
          type="button"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#001F3F]/20 bg-white text-[#001F3F]"
          aria-label="הסבר על שלח לכולם"
          aria-expanded={dialog?.type === "help"}
          aria-controls="search-broadcast-help"
          onClick={() => setDialog({ type: "help" })}
        >
          <CircleHelp className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {dialogNode}
    </>
  );
}
