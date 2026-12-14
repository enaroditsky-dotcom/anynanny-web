"use client";

import { useId, useState } from "react";
import { Lock } from "lucide-react";
import { displayableMaskedPhone } from "@/lib/sitter/masked-phone-display";
import { sitterPhoneLockGuidance, type SitterPhoneLockContext } from "@/lib/sitter/phone-lock-guidance";

export const SITTER_PHONE_LOCK_LABEL = "הטלפון נעול";
export const SITTER_PHONE_LOCK_GUIDANCE = sitterPhoneLockGuidance();

type MaskedSitterPhoneProps = {
  /** Server-masked display text only. Omit when no masked value exists. */
  maskedPhone?: string | null;
  variant?: "profile" | "search";
  phoneContext?: SitterPhoneLockContext;
};

export function MaskedSitterPhone({
  maskedPhone = null,
  variant = "profile",
  phoneContext
}: MaskedSitterPhoneProps) {
  const [open, setOpen] = useState(false);
  const noteId = useId();
  const shown = displayableMaskedPhone(maskedPhone);
  const label = shown ?? SITTER_PHONE_LOCK_LABEL;

  const button = (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={noteId}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setOpen(true);
      }}
      className={
        variant === "search"
          ? "inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-right transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001F3F]"
          : "inline-flex min-h-11 max-w-full min-w-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-right transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001F3F]"
      }
    >
      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
      <span className="truncate text-sm font-bold text-[#001F3F]" dir={shown ? "ltr" : "rtl"}>
        {label}
      </span>
    </button>
  );

  const note = open ? (
    <p
      id={noteId}
      className="mt-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-right text-sm font-medium leading-snug text-[#001F3F]"
      role="status"
    >
      {sitterPhoneLockGuidance(phoneContext)}
    </p>
  ) : null;

  if (variant === "search") {
    return (
      <div className="min-w-0">
        {button}
        {note}
      </div>
    );
  }

  return (
    <div dir="rtl">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-xs font-semibold text-slate-500">טלפון</span>
        {button}
      </div>
      {note}
    </div>
  );
}
