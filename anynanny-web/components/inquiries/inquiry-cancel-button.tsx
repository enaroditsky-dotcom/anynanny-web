"use client";

import { useCallback, useState } from "react";
import { inquiryReasonMessage } from "@/lib/inquiries/messages";

export const INQUIRY_CANCEL_COPY = {
  action: "ביטול הפנייה",
  busy: "מבטלים…",
  confirm: "לבטל את פניית ההיכרות?",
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
  const [busy, setBusy] = useState(false);

  const handleClick = useCallback(async () => {
    if (busy || disabled || !inquiryId.trim()) return;
    if (!window.confirm(INQUIRY_CANCEL_COPY.confirm)) return;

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
    }
  }, [busy, disabled, inquiryId, onError, onSuccess]);

  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void handleClick();
      }}
      disabled={busy || disabled}
      className={
        className ||
        "text-xs font-semibold text-rose-700 underline underline-offset-2 hover:text-rose-800 disabled:opacity-50"
      }
    >
      {busy ? INQUIRY_CANCEL_COPY.busy : INQUIRY_CANCEL_COPY.action}
    </button>
  );
}
