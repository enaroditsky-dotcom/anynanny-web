"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useOnlineRetryNonce } from "@/lib/auth/use-online-retry-nonce";
import { browserAuthFailureMessage, resolveBrowserAuth } from "@/lib/supabase/browser-auth";
import { BookingScheduleText } from "@/components/bookings/booking-schedule-label";
import { DeleteConversationDialog } from "@/components/chat/delete-conversation-dialog";
import { SwipeToDeleteRow } from "@/components/chat/swipe-to-delete-row";
import { PageBackLink, PageBackRow } from "@/components/navigation/page-back-link";
import {
  fetchBookingChatInboxForRole,
  hideBookingChatForUser,
  type BookingChatInboxRow
} from "@/lib/chat/booking-messages";
import { chatLifecycleFromInboxRow, type ChatLifecycle } from "@/lib/chat/chat-lifecycle";
import { filterRowsByHide } from "@/lib/chat/chat-visibility";
import { chatInboxListMaxHeight } from "@/lib/chat/inbox-list-layout";
import { conversationMatchesInboxQuery, inboxSearchHasNoMatches } from "@/lib/chat/inbox-search";
import { hideInquiryChatForUser, loadInquiryChatHides } from "@/lib/chat/inquiry-chat-hides";
import { CHAT_INCOMING_MESSAGE_EVENT, notifyChatUnreadChanged } from "@/lib/chat/unread-messages";
import { InquiryConversationCard } from "@/components/inquiries/inquiry-conversation-card";
import {
  inquiryActivityAt,
  inquiryInboxSection,
  inquiryPreview,
  parseInquiryInboxPayload,
  type InquiryInboxRow
} from "@/lib/inquiries/messages";
import { refreshAppBadgeBestEffort } from "@/lib/push/refresh-badge";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type BookingChatInboxProps = {
  role: "parent" | "sitter";
  dashboardHref: string;
  chatHref: (bookingId: string) => string;
  emptyPartnerLabel: string;
  emptyDescription: string;
  emptyActionHref?: string;
  emptyActionLabel?: string;
  tourAnchor?: string;
};

function ConversationCard({
  row,
  lifecycle,
  chatHref,
  emptyPartnerLabel
}: {
  row: BookingChatInboxRow;
  lifecycle: ChatLifecycle;
  chatHref: (bookingId: string) => string;
  emptyPartnerLabel: string;
}) {
  const past = lifecycle.section === "past";
  const cancelled = lifecycle.kind === "cancelled";
  const completed = lifecycle.kind === "completed";
  const partnerLabel = row.partner_name ?? emptyPartnerLabel;

  return (
    <div className="relative">
      <Link
        href={chatHref(row.booking_id)}
        draggable={false}
        className={`flex flex-row-reverse items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-sm transition ${
          past
            ? "border-slate-200 bg-slate-50 hover:bg-slate-100/80"
            : "border-navy-header/10 bg-white hover:bg-brand-cream/40"
        }`}
      >
        <span className="text-xs tabular-nums text-slate-500">
          {new Date(row.last_message_at).toLocaleDateString("he-IL", { dateStyle: "short" })}
        </span>
        <span className="min-w-0 flex-1 text-right">
          <span className="flex min-w-0 items-center justify-end gap-1.5">
            <span className={`truncate text-sm font-semibold ${past ? "text-slate-700" : "text-[#001F3F]"}`}>
              {partnerLabel}
            </span>
            {row.partner_public_id ? (
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold tabular-nums text-slate-600 ring-1 ring-slate-200/80">
                {row.partner_public_id} ID
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-xs text-slate-500">
            <BookingScheduleText label={row.schedule_label} />
          </span>
          {lifecycle.label ? (
            <span
              className={`mt-0.5 block text-[11px] font-medium ${
                cancelled ? "text-orange-800/90" : completed ? "text-slate-600" : "text-slate-500"
              }`}
            >
              {lifecycle.label}
            </span>
          ) : null}
        </span>
        <MessageCircle
          className={`h-5 w-5 shrink-0 ${past ? "text-slate-400" : "text-[#001F3F]"}`}
          aria-hidden
        />
      </Link>
    </div>
  );
}

type InboxListItem =
  | { kind: "booking"; key: string; at: number; row: BookingChatInboxRow }
  | { kind: "inquiry"; key: string; at: number; row: InquiryInboxRow };

function ConversationSection({
  title,
  items,
  nowMs,
  chatHref,
  emptyPartnerLabel,
  snapBackSignal,
  onRequestDelete,
  role,
  onInquiryChanged,
  onInquiryError
}: {
  title: string;
  items: InboxListItem[];
  nowMs: number;
  chatHref: (bookingId: string) => string;
  emptyPartnerLabel: string;
  snapBackSignal: number;
  onRequestDelete: (item: InboxListItem) => void;
  role: "parent" | "sitter";
  onInquiryChanged: () => void;
  onInquiryError: (message: string) => void;
}) {
  const headingId = useId();
  if (items.length === 0) return null;
  return (
    <section className="min-w-0 space-y-2" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-right text-sm font-bold text-navy-header">
        {title}
      </h2>
      <ul
        data-chat-list-scroll=""
        className="space-y-2 overflow-x-hidden overflow-y-auto overscroll-y-contain [-webkit-overflow-scrolling:touch] [scrollbar-color:rgb(148_163_184/0.45)_transparent] [scrollbar-width:thin]"
        style={{ maxHeight: chatInboxListMaxHeight() }}
      >
        {items.map((item) => {
          const partnerLabel =
            item.kind === "booking"
              ? (item.row.partner_name ?? emptyPartnerLabel)
              : item.row.counterpartName || (role === "sitter" ? "הורה" : "בייביסיטר");
          return (
            <SwipeToDeleteRow
              key={item.key}
              deleteLabel={`מחיקת השיחה עם ${partnerLabel}`}
              snapBackSignal={snapBackSignal}
              onRequestDelete={() => onRequestDelete(item)}
            >
              {item.kind === "booking" ? (
                <ConversationCard
                  row={item.row}
                  lifecycle={chatLifecycleFromInboxRow(item.row, nowMs)}
                  chatHref={chatHref}
                  emptyPartnerLabel={emptyPartnerLabel}
                />
              ) : (
                <InquiryConversationCard
                  row={item.row}
                  role={role}
                  onCancelled={onInquiryChanged}
                  onCancelError={onInquiryError}
                />
              )}
            </SwipeToDeleteRow>
          );
        })}
      </ul>
    </section>
  );
}

function BookingChatInbox({
  role,
  dashboardHref,
  chatHref,
  emptyPartnerLabel,
  emptyDescription,
  emptyActionHref,
  emptyActionLabel,
  tourAnchor
}: BookingChatInboxProps) {
  const { isLoading, signedIn, effectiveRole, user } = useAuth();
  const authRetry = useOnlineRetryNonce();
  const accountUserIdRef = useRef<string | null>(null);
  accountUserIdRef.current = signedIn ? user?.id ?? null : null;
  const searchId = useId();
  const [inbox, setInbox] = useState<BookingChatInboxRow[]>([]);
  const [inquiries, setInquiries] = useState<InquiryInboxRow[]>([]);
  const [inquiryError, setInquiryError] = useState<string | null>(null);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<InboxListItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [snapBackSignal, setSnapBackSignal] = useState(0);
  const nowMs = Date.now();

  const loadInbox = useCallback(async () => {
    const expectedId = accountUserIdRef.current;
    if (!expectedId) {
      authRetry.noteSettled();
      setInbox([]);
      setInquiries([]);
      setLoadingInbox(false);
      return;
    }
    const auth = await resolveBrowserAuth();
    if (accountUserIdRef.current !== expectedId) return;
    if (!auth.ok) {
      if (auth.reason === "unavailable") {
        authRetry.noteUnavailable();
        if (authRetry.exhausted) setLoadingInbox(false);
        return;
      }
      authRetry.noteSettled();
      setInbox([]);
      setInquiries([]);
      setLoadingInbox(false);
      return;
    }
    if (auth.userId !== expectedId) {
      setInbox([]);
      setInquiries([]);
      setLoadingInbox(false);
      return;
    }
    authRetry.noteSettled();

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setLoadingInbox(false);
      return;
    }

    const { rows, error } = await fetchBookingChatInboxForRole(supabase, auth.userId, role);
    if (accountUserIdRef.current !== expectedId) return;
    if (error) {
      setInbox([]);
    } else {
      setInbox(rows);
    }

    const inquiryEndpoint = role === "sitter" ? "/api/sitter/inquiries" : "/api/parent/inquiries";
    try {
      const response = await fetch(inquiryEndpoint, { credentials: "same-origin", cache: "no-store" });
      const data = (await response.json().catch(() => null)) as { inquiries?: unknown[] } | null;
      if (accountUserIdRef.current !== expectedId) return;
      const parsed = Array.isArray(data?.inquiries)
        ? data.inquiries
            .map(parseInquiryInboxPayload)
            .filter((row): row is InquiryInboxRow => Boolean(row))
        : [];
      const hides = response.ok
        ? await loadInquiryChatHides(
            supabase,
            auth.userId,
            parsed.map((row) => row.id)
          )
        : new Map<string, string>();
      if (accountUserIdRef.current !== expectedId) return;
      setInquiries(response.ok ? filterRowsByHide(parsed, hides, (row) => row.id, inquiryActivityAt) : []);
    } catch {
      if (accountUserIdRef.current === expectedId) setInquiries([]);
    }
    if (accountUserIdRef.current === expectedId) setLoadingInbox(false);
  }, [authRetry.exhausted, authRetry.noteSettled, authRetry.noteUnavailable, role]);

  useEffect(() => {
    if (isLoading) return;
    if (!signedIn) {
      authRetry.noteSettled();
      setInbox([]);
      setInquiries([]);
      setLoadingInbox(false);
      return;
    }
    if (effectiveRole !== role) return;
    void loadInbox();
  }, [authRetry.nonce, authRetry.noteSettled, effectiveRole, isLoading, loadInbox, role, signedIn, user?.id]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void loadInbox();
    };
    window.addEventListener(CHAT_INCOMING_MESSAGE_EVENT, refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener(CHAT_INCOMING_MESSAGE_EVENT, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadInbox]);

  const grouped = useMemo(() => {
    const active: InboxListItem[] = [];
    const past: InboxListItem[] = [];
    for (const row of inbox) {
      const item: InboxListItem = {
        kind: "booking",
        key: `booking:${row.booking_id}`,
        at: Date.parse(row.last_message_at),
        row
      };
      if (chatLifecycleFromInboxRow(row, nowMs).section === "active") active.push(item);
      else past.push(item);
    }
    for (const row of inquiries) {
      const item: InboxListItem = {
        kind: "inquiry",
        key: `inquiry:${row.id}`,
        at: Date.parse(inquiryActivityAt(row)),
        row
      };
      if (inquiryInboxSection(row.status) === "active") active.push(item);
      else past.push(item);
    }
    const byRecent = (a: InboxListItem, b: InboxListItem) => b.at - a.at;
    active.sort(byRecent);
    past.sort(byRecent);
    return { active, past };
  }, [inbox, inquiries, nowMs]);

  const filtered = useMemo(
    () => ({
      active: grouped.active.filter((item) =>
        item.kind === "booking"
          ? conversationMatchesInboxQuery(item.row, query)
          : conversationMatchesInboxQuery(
              {
                partner_name: item.row.counterpartName,
                partner_public_id: item.row.counterpartPublicId,
                message_preview: inquiryPreview(item.row)
              },
              query
            )
      ),
      past: grouped.past.filter((item) =>
        item.kind === "booking"
          ? conversationMatchesInboxQuery(item.row, query)
          : conversationMatchesInboxQuery(
              {
                partner_name: item.row.counterpartName,
                partner_public_id: item.row.counterpartPublicId,
                message_preview: inquiryPreview(item.row)
              },
              query
            )
      )
    }),
    [grouped, query]
  );
  const noMatches = inboxSearchHasNoMatches(query, filtered.active.length + filtered.past.length);

  const requestDelete = useCallback((item: InboxListItem) => {
    setDeleteError(null);
    setPendingDelete(item);
  }, []);

  const cancelDelete = useCallback(() => {
    if (deleteBusy) return;
    setPendingDelete(null);
    setDeleteError(null);
    setSnapBackSignal((value) => value + 1);
  }, [deleteBusy]);

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete || deleteBusy) return;
    const auth = await resolveBrowserAuth();
    if (!auth.ok) {
      setDeleteError(browserAuthFailureMessage(auth.reason, "יש להתחבר מחדש"));
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setDeleteError("לא הצלחנו להסתיר את השיחה. נסו שוב.");
      return;
    }

    setDeleteBusy(true);
    const { error } =
      pendingDelete.kind === "booking"
        ? await hideBookingChatForUser(supabase, pendingDelete.row.booking_id, auth.userId)
        : await hideInquiryChatForUser(supabase, pendingDelete.row.id, auth.userId);
    setDeleteBusy(false);
    if (error) {
      setDeleteError(error);
      return;
    }

    if (pendingDelete.kind === "booking") {
      const removedId = pendingDelete.row.booking_id;
      setInbox((current) => current.filter((row) => row.booking_id !== removedId));
    } else {
      const removedId = pendingDelete.row.id;
      setInquiries((current) => current.filter((row) => row.id !== removedId));
    }
    setPendingDelete(null);
    setDeleteError(null);
    notifyChatUnreadChanged();
    await refreshAppBadgeBestEffort(auth.userId);
  }, [deleteBusy, pendingDelete]);

  return (
    <>
      <div {...(tourAnchor ? { "data-tour": tourAnchor } : {})} className="space-y-2">
        <PageBackRow>
          <PageBackLink href={dashboardHref} />
        </PageBackRow>
        <h1 className="text-right text-lg font-bold text-navy-header">הודעות</h1>
      </div>

      {loadingInbox ? (
        <p className="text-right text-sm text-slate-600">טוען שיחות…</p>
      ) : (
        <>
          <div>
            <label htmlFor={searchId} className="sr-only">
              חיפוש לפי שם או ID
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="חיפוש לפי שם או ID"
              aria-label="חיפוש לפי שם או ID"
              autoComplete="off"
              className="w-full rounded-xl border border-navy-header/15 bg-white px-3 py-2 text-right text-sm text-navy-header outline-none ring-navy-header/20 placeholder:text-slate-400 focus:ring-2"
            />
          </div>

          {inquiryError ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-right text-xs text-rose-900">
              {inquiryError}
            </p>
          ) : null}
          {inbox.length === 0 && inquiries.length === 0 && !query.trim() ? (
            <section className="rounded-2xl border border-navy-header/10 bg-white p-6 text-center shadow-sm">
              <MessageCircle className="mx-auto h-8 w-8 text-navy-header" strokeWidth={1.75} />
              <p className="mt-3 text-base font-semibold text-navy-900">אין שיחות עדיין</p>
              <p className="mt-1 text-sm text-navy-700">{emptyDescription}</p>
              {emptyActionHref && emptyActionLabel ? (
                <Link href={emptyActionHref} className="mt-4 inline-block text-sm font-semibold text-emerald-800 underline">
                  {emptyActionLabel}
                </Link>
              ) : null}
            </section>
          ) : noMatches ? (
            <p
              className="rounded-2xl border border-navy-header/10 bg-white px-4 py-6 text-center text-sm font-medium text-slate-600 shadow-sm"
              role="status"
            >
              לא נמצאה שיחה מתאימה
            </p>
          ) : (
            <div className="min-w-0 space-y-5">
              <ConversationSection
                title="שיחות פתוחות"
                items={filtered.active}
                nowMs={nowMs}
                chatHref={chatHref}
                emptyPartnerLabel={emptyPartnerLabel}
                snapBackSignal={snapBackSignal}
                onRequestDelete={requestDelete}
                role={role}
                onInquiryChanged={() => {
                  setInquiryError(null);
                  void loadInbox();
                }}
                onInquiryError={setInquiryError}
              />
              <ConversationSection
                title="שיחות קודמות"
                items={filtered.past}
                nowMs={nowMs}
                chatHref={chatHref}
                emptyPartnerLabel={emptyPartnerLabel}
                snapBackSignal={snapBackSignal}
                onRequestDelete={requestDelete}
                role={role}
                onInquiryChanged={() => {
                  setInquiryError(null);
                  void loadInbox();
                }}
                onInquiryError={setInquiryError}
              />
            </div>
          )}
        </>
      )}

      <DeleteConversationDialog
        open={pendingDelete !== null}
        busy={deleteBusy}
        error={deleteError}
        onClose={cancelDelete}
        onConfirm={() => {
          void confirmDelete();
        }}
      />
    </>
  );
}

export function ParentBookingChatInbox() {
  return (
    <BookingChatInbox
      role="parent"
      dashboardHref="/parent/dashboard"
      chatHref={(bookingId) => `/parent/chat/${encodeURIComponent(bookingId)}`}
      emptyPartnerLabel="בייביסיטר"
      emptyDescription="שלחו פניית היכרות או בקשת משמרת לבייביסיטרית כדי להתחיל שיחה."
      emptyActionHref="/parent/search"
      emptyActionLabel="לחיפוש בייביסיטרים"
      tourAnchor="messages-chat"
    />
  );
}

export function SitterBookingChatInbox() {
  return (
    <BookingChatInbox
      role="sitter"
      dashboardHref="/sitter/dashboard"
      chatHref={(bookingId) => `/sitter/chat/${encodeURIComponent(bookingId)}`}
      emptyPartnerLabel="הורה"
      emptyDescription="כאן יופיעו פניות היכרות ושיחות ממשמרות."
      tourAnchor="sitter-messages-chat"
    />
  );
}
