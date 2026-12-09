"use client";

import { useCallback, useId, useState } from "react";
import { inquiryReasonMessage } from "@/lib/inquiries/messages";

export const INQUIRY_CANCEL_COPY = {
  title: "ביטול פניית היכרות",
  message: "האם לבטל את פניית ההיכרות?",
  action: "ביטול הפנייה",
  back: "חזרה",
  busy: "מבטלים…",
  genericError: "לא ניתן לבטל את הפנייה."
} as const;

type InquiryCancelButtonProps = {
  inquiryId: string;
  disabled?: boolean;
  className?: string;
  onSuccess?: () => void;
  onError?: (message: string) => void;
};

export function InquiryCancelButton({
  inquiryId,
  disabled = false,
  className = "",
  onSuccess,
  onError
}: InquiryCancelButtonProps) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const cancelInquiry = useCallback(async () => {
    if (busy || disabled || !inquiryId.trim()) return;

    setBusy(true);
    try {
      const response = await fetch("/api/parent/inquiries", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inquiryId, decision: "cancel" })
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        onError?.(data?.error || inquiryReasonMessage(null));
        return;
      }
      onSuccess?.();
    } catch {
      onError?.(INQUIRY_CANCEL_COPY.genericError);
    } finally {
      setBusy(false);
      setConfirmOpen(false);
    }
  }, [busy, disabled, inquiryId, onError, onSuccess]);

  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (busy || disabled || !inquiryId.trim()) return;
          setConfirmOpen(true);
        }}
        disabled={busy || disabled}
        className={
          className ||
          "text-xs font-semibold text-rose-700 underline underline-offset-2 hover:text-rose-800 disabled:opacity-50"
        }
      >
        {busy ? INQUIRY_CANCEL_COPY.busy : INQUIRY_CANCEL_COPY.action}
      </button>
      {confirmOpen ? (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-[#001F3F]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!busy) setConfirmOpen(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-[#FDFBF6] p-5 text-right shadow-2xl"
            dir="rtl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id={titleId} className="text-lg font-bold text-[#001F3F]">
              {INQUIRY_CANCEL_COPY.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{INQUIRY_CANCEL_COPY.message}</p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void cancelInquiry();
                }}
                className="min-h-11 rounded-2xl bg-[#001F3F] px-3 text-sm font-bold text-white disabled:opacity-70"
              >
                {busy ? INQUIRY_CANCEL_COPY.busy : INQUIRY_CANCEL_COPY.action}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setConfirmOpen(false);
                }}
                className="min-h-11 rounded-2xl border border-slate-300 bg-white px-3 text-sm font-bold text-[#001F3F] disabled:opacity-70"
              >
                {INQUIRY_CANCEL_COPY.back}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
