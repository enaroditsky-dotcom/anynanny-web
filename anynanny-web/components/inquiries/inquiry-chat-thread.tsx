"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PageBackLink } from "@/components/navigation/page-back-link";
import { ChatThreadSurface } from "@/components/chat/chat-thread-surface";
import { InquiryCancelButton } from "@/components/inquiries/inquiry-cancel-button";
import { CHAT_CLOSED_SUPPORT_COPY } from "@/lib/chat/chat-lifecycle";
import { insertTextAtSelection } from "@/lib/chat/emoji-insert";
import { isNearScrollBottom, setChatComposerActive } from "@/lib/chat/composer-chrome";
import {
  INQUIRY_VIEWED_EVENT,
  inquiryReasonMessage,
  type InquiryStatus
} from "@/lib/inquiries/messages";
import {
  INQUIRY_MESSAGES_TABLE,
  appendInquiryMessage,
  fetchInquiryThread,
  markInquiryMessagesRead,
  mergeInquiryMessages,
  normalizeInquiryMessageRow,
  sendInquiryMessage,
  type InquiryMessageRow,
  type InquiryThreadState
} from "@/lib/inquiries/thread";
import { markNotificationsReadBestEffort } from "@/lib/notifications/read-state";
import { resolveBrowserAuth } from "@/lib/supabase/browser-auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { removeRealtimeChannel, subscribePostgresChanges } from "@/lib/supabase/subscribe-postgres-changes";

const CLOSED_HEADLINE: Partial<Record<InquiryStatus, string>> = {
  declined: "השיחה נסגרה – הפנייה נדחתה.",
  cancelled: "השיחה נסגרה – הפנייה בוטלה.",
  expired: "השיחה נסגרה – הפנייה פגה."
};

function closedCopy(status: string | null): { headline: string; support: string } | null {
  if (status !== "declined" && status !== "cancelled" && status !== "expired") return null;
  return {
    headline: CLOSED_HEADLINE[status] ?? "השיחה נסגרה.",
    support: CHAT_CLOSED_SUPPORT_COPY
  };
}

export function InquiryChatThread({
  inquiryId,
  role,
  messagesHref
}: {
  inquiryId: string;
  role: "parent" | "sitter";
  messagesHref: string;
}) {
  const [thread, setThread] = useState<InquiryThreadState | null>(null);
  const [counterpartName, setCounterpartName] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const messageInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pendingSelectionRef = useRef<number | null>(null);
  const blurHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stickToBottomRef = useRef(true);
  const endpoint = role === "sitter" ? "/api/sitter/inquiries" : "/api/parent/inquiries";

  const applyMessages = useCallback((incoming: InquiryMessageRow, inquiry: string) => {
    setThread((current) => {
      if (!current) return current;
      return { ...current, messages: appendInquiryMessage(current.messages, incoming, inquiry) };
    });
  }, []);

  const load = useCallback(async () => {
    setLoadState("loading");
    setLoadError(null);
    setActionError(null);
    const auth = await resolveBrowserAuth();
    const supabase = getSupabaseBrowserClient();
    if (!auth.ok || !supabase) {
      setLoadError(auth.ok ? "Supabase לא זמין" : "יש להתחבר מחדש");
      setLoadState("error");
      return;
    }
    setUserId(auth.userId);
    const [{ thread: next, error: threadError }] = await Promise.all([
      fetchInquiryThread(supabase, inquiryId),
      (async () => {
        try {
          const response = await fetch(endpoint, { credentials: "same-origin", cache: "no-store" });
          const data = (await response.json().catch(() => null)) as {
            inquiries?: Array<{ id?: string; counterpartName?: string | null }>;
          } | null;
          const row = data?.inquiries?.find((item) => item.id === inquiryId);
          setCounterpartName(row?.counterpartName ?? null);
        } catch {
          setCounterpartName(null);
        }
      })()
    ]);
    if (threadError || !next.ok) {
      setThread(next);
      setLoadError(threadError ? "לא ניתן לטעון את השיחה." : inquiryReasonMessage(next.reason));
      setLoadState("error");
      return;
    }
    setLoadState("ready");
    setThread((current) => ({ ...next, messages: mergeInquiryMessages(next.messages, current?.messages ?? []) }));
    await markInquiryMessagesRead(supabase, inquiryId);
    await markNotificationsReadBestEffort(supabase, auth.userId, {
      kind: "introductory_inquiry",
      inquiryId
    });
    window.dispatchEvent(new CustomEvent(INQUIRY_VIEWED_EVENT, { detail: { inquiryId } }));
  }, [endpoint, inquiryId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !userId) return;
    const channel = subscribePostgresChanges(
      supabase,
      `inquiry-messages-${inquiryId}`,
      {
        event: "INSERT",
        table: INQUIRY_MESSAGES_TABLE,
        filter: `inquiry_id=eq.${inquiryId}`,
        handler: (payload) => {
          const incoming = normalizeInquiryMessageRow(payload.new);
          if (!incoming) return;
          applyMessages(incoming, inquiryId);
          if (incoming.sender_id !== userId) {
            void markInquiryMessagesRead(supabase, inquiryId);
          }
        }
      }
    );
    return () => {
      removeRealtimeChannel(supabase, channel);
      if (blurHideTimerRef.current) clearTimeout(blurHideTimerRef.current);
      setChatComposerActive(false);
    };
  }, [applyMessages, inquiryId, userId]);

  useEffect(() => {
    const cursor = pendingSelectionRef.current;
    if (cursor == null) return;
    pendingSelectionRef.current = null;
    const input = messageInputRef.current;
    if (!input) return;
    input.focus();
    input.setSelectionRange(cursor, cursor);
  }, [draft]);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const list = messageListRef.current;
    if (list && list.scrollHeight > list.clientHeight + 4) {
      list.scrollTop = list.scrollHeight;
      return;
    }
    const scrolling = (document.getElementById("app-shell-scroll") ??
      document.scrollingElement ??
      document.documentElement) as HTMLElement;
    scrolling.scrollTop = scrolling.scrollHeight;
  }, [thread?.messages]);

  const revealComposer = useCallback(() => {
    composerRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, []);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || sending || !thread?.writable) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !userId) return;
    const text = draft.trim();
    setSending(true);
    setActionError(null);
    const result = await sendInquiryMessage(supabase, inquiryId, text);
    setSending(false);
    if (result.message) {
      setDraft("");
      stickToBottomRef.current = true;
      applyMessages(result.message, inquiryId);
      return;
    }
    setActionError(result.error ?? inquiryReasonMessage(result.reason));
    if (result.reason && result.reason !== "invalid") {
      setThread((current) => (current ? { ...current, writable: false, status: result.reason } : current));
    }
  }

  async function act(decision: "acknowledge" | "decline" | "cancel") {
    setBusy(true);
    setActionError(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inquiryId, decision })
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setActionError(data?.error || inquiryReasonMessage(null));
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  const closed = thread?.writable === false && thread.ok;
  const copy = closedCopy(thread?.status ?? null);
  const fallbackName = role === "sitter" ? "הורה" : "בייביסיטר";

  return (
    <section className="space-y-3 text-right" dir="rtl" data-inquiry-thread={inquiryId}>
      <div className="flex w-full items-center justify-between gap-3" dir="ltr">
        <PageBackLink href={messagesHref} />
        <h1 className="min-w-0 truncate text-right text-lg font-bold text-[#001F3F]" dir="rtl">
          {counterpartName || fallbackName}
        </h1>
      </div>
      {loadState === "ready" && actionError ? <p className="text-sm font-bold text-rose-700">{actionError}</p> : null}
      {loadState === "ready" && thread?.ok && thread.status === "open" && role === "sitter" ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void act("acknowledge")}
            className="min-h-11 rounded-xl bg-[#001F3F] px-2 text-sm font-bold text-white disabled:opacity-70"
          >
            מאשרת יצירת קשר
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void act("decline")}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm font-bold text-[#001F3F] disabled:opacity-70"
          >
            דוחה את הפנייה
          </button>
        </div>
      ) : null}
      {loadState === "ready" && thread?.ok && thread.status === "open" && role === "parent" ? (
        <div className="text-right">
          <InquiryCancelButton
            inquiryId={inquiryId}
            disabled={busy}
            onSuccess={() => void load()}
            onError={setActionError}
          />
        </div>
      ) : null}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-navy-header/10 bg-gray-50 shadow-sm" dir="rtl">
        {loadState === "error" ? (
          <div className="space-y-2 p-4 text-right">
            <p className="text-sm font-bold text-rose-700">{loadError || "לא ניתן לטעון את השיחה."}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-[#001F3F]"
            >
              נסו שוב
            </button>
          </div>
        ) : loadState === "ready" && userId && thread?.ok ? (
          <ChatThreadSurface
            messages={thread?.messages ?? []}
            userId={userId}
            closed={Boolean(closed)}
            closedHeadline={copy?.headline ?? "השיחה נסגרה."}
            closedSupport={copy?.support ?? CHAT_CLOSED_SUPPORT_COPY}
            sending={sending}
            draft={draft}
            onDraftChange={setDraft}
            onSubmit={(event) => void send(event)}
            onInsertEmoji={(emoji) => {
              const input = messageInputRef.current;
              const start = input?.selectionStart ?? draft.length;
              const end = input?.selectionEnd ?? start;
              const next = insertTextAtSelection(draft, emoji, start, end);
              pendingSelectionRef.current = next.selectionStart;
              setDraft(next.value);
            }}
            onComposerFocus={() => {
              if (blurHideTimerRef.current) {
                clearTimeout(blurHideTimerRef.current);
                blurHideTimerRef.current = null;
              }
              setChatComposerActive(true);
              requestAnimationFrame(() => revealComposer());
            }}
            onComposerBlur={() => {
              if (blurHideTimerRef.current) clearTimeout(blurHideTimerRef.current);
              blurHideTimerRef.current = setTimeout(() => setChatComposerActive(false), 250);
            }}
            onEmojiOpenChange={(open) => {
              if (open) {
                if (blurHideTimerRef.current) {
                  clearTimeout(blurHideTimerRef.current);
                  blurHideTimerRef.current = null;
                }
                setChatComposerActive(true);
                requestAnimationFrame(() => revealComposer());
                return;
              }
              if (document.activeElement === messageInputRef.current) return;
              if (blurHideTimerRef.current) clearTimeout(blurHideTimerRef.current);
              blurHideTimerRef.current = setTimeout(() => setChatComposerActive(false), 250);
            }}
            messageListRef={messageListRef}
            composerRef={composerRef}
            messageInputRef={messageInputRef}
            messagesEndRef={messagesEndRef}
            onMessageListScroll={() => {
              const list = messageListRef.current;
              if (!list) return;
              stickToBottomRef.current =
                list.scrollHeight <= list.clientHeight + 4 || isNearScrollBottom(list);
            }}
          />
        ) : (
          <p className="p-4 text-sm text-slate-600">טוען שיחה…</p>
        )}
      </div>
    </section>
  );
}
