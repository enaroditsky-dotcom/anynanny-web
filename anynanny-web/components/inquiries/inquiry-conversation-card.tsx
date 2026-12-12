"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { InquiryCancelButton } from "@/components/inquiries/inquiry-cancel-button";
import {
  inquiryActivityAt,
  inquiryConversationHref,
  inquiryPreview,
  type InquiryInboxRow
} from "@/lib/inquiries/messages";

const STATUS_LABEL: Partial<Record<InquiryInboxRow["status"], string>> = {
  open: "ממתינה",
  acknowledged: "אושר יצירת קשר",
  declined: "נדחתה",
  cancelled: "בוטלה",
  expired: "פגה"
};

export function InquiryConversationCard({
  row,
  role,
  onCancelled,
  onCancelError
}: {
  row: InquiryInboxRow;
  role: "parent" | "sitter";
  onCancelled?: () => void;
  onCancelError?: (message: string) => void;
}) {
  const past = row.status !== "open" && row.status !== "acknowledged";
  const partnerLabel = row.counterpartName || (role === "sitter" ? "הורה" : "בייביסיטר");
  const preview = inquiryPreview(row);
  const activity = inquiryActivityAt(row);
  const activityLabel = Number.isFinite(Date.parse(activity))
    ? new Date(activity).toLocaleDateString("he-IL", { dateStyle: "short" })
    : "";
  const statusLabel = STATUS_LABEL[row.status] ?? "";

  return (
    <div
      className={`relative min-w-0 overflow-hidden rounded-2xl border shadow-sm ${
        past ? "border-slate-200 bg-slate-50" : "border-navy-header/10 bg-white"
      }`}
      data-inquiry-card={row.id}
    >
      <span className="pointer-events-none absolute left-2 top-2 z-20 rounded-full bg-[#F4E7C3] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#001F3F]">
        פניית היכרות
      </span>
      <Link
        href={inquiryConversationHref(role, row.id)}
        className="flex min-w-0 items-center justify-between gap-3 px-4 pb-2 pt-6"
      >
        <MessageCircle className={`h-5 w-5 shrink-0 ${past ? "text-slate-400" : "text-[#001F3F]"}`} aria-hidden />
        <span className="min-w-0 flex-1 text-right">
          <span className="flex min-w-0 items-center justify-start gap-1.5">
            <span className={`truncate text-sm font-semibold ${past ? "text-slate-700" : "text-[#001F3F]"}`}>
              {partnerLabel}
            </span>
            {row.counterpartPublicId ? (
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold tabular-nums text-slate-600 ring-1 ring-slate-200/80">
                {row.counterpartPublicId} ID
              </span>
            ) : null}
            {row.unread ? (
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C5A059]" aria-label="לא נקרא" />
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-right text-xs text-slate-500">{preview}</span>
          {statusLabel ? (
            <span className={`mt-0.5 block text-right text-[11px] font-medium ${past ? "text-orange-800/90" : "text-slate-500"}`}>
              {statusLabel}
            </span>
          ) : null}
        </span>
        <span className="text-xs tabular-nums text-slate-500">{activityLabel}</span>
      </Link>
      {role === "parent" && row.status === "open" ? (
        <div className="px-4 pb-3 text-right">
          <InquiryCancelButton inquiryId={row.id} onSuccess={onCancelled} onError={onCancelError} />
        </div>
      ) : null}
    </div>
  );
}
