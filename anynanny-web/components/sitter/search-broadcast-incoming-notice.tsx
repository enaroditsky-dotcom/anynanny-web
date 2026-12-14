"use client";

import { Calendar, Clock, MapPin, X } from "lucide-react";
import { SearchBroadcastResponseActions } from "@/components/sitter/search-broadcast-response-actions";
import {
  SEARCH_BROADCAST_INCOMING_BODY,
  SEARCH_BROADCAST_INCOMING_TITLE,
  SEARCH_BROADCAST_INTEREST_NOTE,
  searchBroadcastNoticeDetails
} from "@/lib/broadcast/search-broadcast";
import type { CanonicalNotificationPayload } from "@/lib/notifications/kinds";

export function SearchBroadcastIncomingNotice({
  payload,
  onDismiss,
  onDone,
  preview = false
}: {
  payload: CanonicalNotificationPayload;
  onDismiss: () => void;
  onDone: () => void;
  preview?: boolean;
}) {
  const details = searchBroadcastNoticeDetails(payload);
  const broadcastId = String(payload.broadcast_id ?? "").trim();
  const facts = [
    details.city ? { key: "city", icon: MapPin, label: details.city } : null,
    details.date ? { key: "date", icon: Calendar, label: details.date } : null,
    details.start || details.end
      ? { key: "time", icon: Clock, label: [details.start, details.end].filter(Boolean).join("–") }
      : null
  ].filter((fact): fact is { key: string; icon: typeof MapPin; label: string } => fact != null);

  return (
    <article
      role="status"
      data-search-broadcast-incoming
      className="pointer-events-auto rounded-2xl border border-amber-300 bg-amber-50 p-2.5 text-right text-amber-950 shadow-md"
      dir="rtl"
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold leading-snug">{SEARCH_BROADCAST_INCOMING_TITLE}</h2>
          <p className="mt-1 text-[12px] leading-snug text-current/80">{SEARCH_BROADCAST_INCOMING_BODY}</p>
          {facts.length > 0 ? (
            <ul className="mt-1.5 space-y-0.5">
              {facts.map((fact) => (
                <li key={fact.key} className="flex items-center justify-start gap-1.5 text-[12px] font-medium">
                  <fact.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate">{fact.label}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-1.5 text-[11px] leading-snug text-current/70">{SEARCH_BROADCAST_INTEREST_NOTE}</p>
          {broadcastId ? (
            <SearchBroadcastResponseActions broadcastId={broadcastId} onDone={onDone} preview={preview} />
          ) : null}
        </div>
        <button
          type="button"
          aria-label="סגור"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-current/70 transition hover:bg-white/70"
          onClick={onDismiss}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </article>
  );
}
