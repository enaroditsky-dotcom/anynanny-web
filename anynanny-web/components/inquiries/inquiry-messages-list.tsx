"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { NOTIFICATIONS_TABLE } from "@/lib/chat/constants";
import {
  INQUIRY_VIEWED_EVENT,
  inquiryConversationHref,
  inquiryReasonMessage,
  type InquiryStatus
} from "@/lib/inquiries/messages";
import { markNotificationsReadBestEffort } from "@/lib/notifications/read-state";
import { resolveBrowserAuth } from "@/lib/supabase/browser-auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type InboxRow = {
  id: string;
  status: InquiryStatus;
  body: string;
  createdAt: string;
  expiresAt: string;
  counterpartName: string | null;
};

const STATUS_LABEL: Record<InquiryStatus, string> = {
  open: "ממתינה",
  acknowledged: "אושר יצירת קשר",
  declined: "נדחתה",
  cancelled: "בוטלה",
  expired: "פגה"
};

function preview(body: string): string {
  const text = body.trim();
  if (text.length <= 90) return text;
  return `${text.slice(0, 90)}…`;
}

export function InquiryMessagesList({ role }: { role: "parent" | "sitter" }) {
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const endpoint = role === "sitter" ? "/api/sitter/inquiries" : "/api/parent/inquiries";
  const fallbackName = role === "sitter" ? "הורה" : "בייביסיטר";

  const load = useCallback(async () => {
    try {
      const response = await fetch(endpoint, { credentials: "same-origin", cache: "no-store" });
      const data = (await response.json().catch(() => null)) as { inquiries?: InboxRow[] } | null;
      if (!response.ok) {
        setError("לא ניתן לטעון את הפניות.");
        setRows([]);
        return;
      }
      setError(null);
      setRows(Array.isArray(data?.inquiries) ? data.inquiries : []);

      const auth = await resolveBrowserAuth();
      const supabase = getSupabaseBrowserClient();
      if (!auth.ok || !supabase) {
        setUnreadIds(new Set());
        return;
      }
      const { data: notes } = await supabase
        .from(NOTIFICATIONS_TABLE)
        .select("payload")
        .eq("user_id", auth.userId)
        .eq("kind", "introductory_inquiry")
        .is("read_at", null);
      const next = new Set<string>();
      for (const note of notes ?? []) {
        const inquiryId = String((note.payload as { inquiry_id?: string } | null)?.inquiry_id ?? "").trim();
        if (inquiryId) next.add(inquiryId);
      }
      setUnreadIds(next);
    } catch {
      setError("לא ניתן לטעון את הפניות.");
      setRows([]);
    } finally {
      setLoaded(true);
    }
  }, [endpoint]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markViewed(id: string) {
    setUnreadIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    window.dispatchEvent(new CustomEvent(INQUIRY_VIEWED_EVENT, { detail: { inquiryId: id } }));
    const auth = await resolveBrowserAuth();
    const supabase = getSupabaseBrowserClient();
    if (!auth.ok || !supabase) return;
    await markNotificationsReadBestEffort(supabase, auth.userId, {
      kind: "introductory_inquiry",
      inquiryId: id
    });
  }

  async function act(id: string, decision: "acknowledge" | "decline" | "cancel") {
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inquiryId: id, decision })
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error || inquiryReasonMessage(null));
        return;
      }
      await markViewed(id);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-3 text-right" dir="rtl" aria-label="פניות היכרות">
      <h2 className="text-base font-bold text-[#001F3F]">פניות היכרות</h2>
      {error ? <p className="text-sm font-bold text-rose-700">{error}</p> : null}
      {!loaded ? <p className="text-sm text-slate-600">טוען פניות…</p> : null}
      {loaded && !error && rows.length === 0 ? (
        <p className="text-sm text-slate-600">אין פניות היכרות.</p>
      ) : null}
      <ul className="space-y-2">
        {rows.map((row) => {
          const expanded = openId === row.id;
          const unread = unreadIds.has(row.id);
          return (
            <li key={row.id} className="rounded-2xl border border-slate-200 bg-white p-3">
              <button
                type="button"
                className="flex w-full items-start justify-between gap-2 text-right"
                aria-expanded={expanded}
                onClick={() => {
                  setOpenId(expanded ? null : row.id);
                  if (!expanded) void markViewed(row.id);
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    {unread ? (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C5A059]" aria-label="לא נקרא" />
                    ) : null}
                    <span className="text-sm font-bold text-[#001F3F]">{row.counterpartName || fallbackName}</span>
                  </span>
                  <span className={`mt-1 block text-sm text-slate-700 ${expanded ? "whitespace-pre-wrap" : ""}`}>
                    {expanded ? row.body : preview(row.body)}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-slate-500">
                  {STATUS_LABEL[row.status] || row.status}
                </span>
              </button>
              <Link
                href={inquiryConversationHref(role, row.id)}
                className="mt-2 inline-flex min-h-11 items-center text-sm font-bold text-[#001F3F] underline"
              >
                פתיחת השיחה
              </Link>
              {expanded && row.status === "open" && role === "sitter" ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void act(row.id, "acknowledge")}
                    className="min-h-11 rounded-xl bg-[#001F3F] px-2 text-sm font-bold text-white disabled:opacity-70"
                  >
                    מאשרת יצירת קשר
                  </button>
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void act(row.id, "decline")}
                    className="min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm font-bold text-[#001F3F] disabled:opacity-70"
                  >
                    דוחה את הפנייה
                  </button>
                </div>
              ) : null}
              {expanded && row.status === "open" && role === "parent" ? (
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void act(row.id, "cancel")}
                  className="mt-3 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-sm font-bold text-[#001F3F] disabled:opacity-70"
                >
                  ביטול הפנייה
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
