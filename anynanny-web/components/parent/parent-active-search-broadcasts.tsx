"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import {
  SearchBroadcastInterestNotice,
  type SearchBroadcastInterestPreview
} from "@/components/parent/search-broadcast-interest-notice";
import {
  parentSearchBroadcastFacts,
  summarizeParentSearchBroadcastResponses,
  type ParentSearchBroadcastCriteria
} from "@/lib/broadcast/parent-active-search-broadcast";
import type { CanonicalNotificationPayload } from "@/lib/notifications/kinds";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type InterestedSitter = {
  sitterId: string;
  payload: CanonicalNotificationPayload;
  preview?: SearchBroadcastInterestPreview;
};

type ActiveCard = {
  id: string;
  city: string | null;
  dateLabel: string | null;
  hoursLabel: string | null;
  recipientCount: number;
  interestedCount: number;
  declinedCount: number;
  awaitingCount: number;
  interested: InterestedSitter[];
};

export type ParentActiveSearchBroadcastFixture = {
  id: string;
  city: string | null;
  dateLabel: string | null;
  hoursLabel: string | null;
  recipientCount: number;
  interestedCount: number;
  declinedCount: number;
  awaitingCount: number;
  interested: {
    sitterId: string;
    name: string;
    serial: string | null;
    city: string | null;
    rate: string | null;
    bookingDate: string | null;
    endBookingDate: string | null;
    startTime: string | null;
    endTime: string | null;
    availabilityCurrent: boolean;
  }[];
};

function fixtureCards(fixture: ParentActiveSearchBroadcastFixture[]): ActiveCard[] {
  return fixture.map((card) => ({
    id: card.id,
    city: card.city,
    dateLabel: card.dateLabel,
    hoursLabel: card.hoursLabel,
    recipientCount: card.recipientCount,
    interestedCount: card.interestedCount,
    declinedCount: card.declinedCount,
    awaitingCount: card.awaitingCount,
    interested: card.interested.map((sitter) => ({
      sitterId: sitter.sitterId,
      payload: {
        broadcast_id: card.id,
        sitter_id: sitter.sitterId,
        decision: "interested",
        booking_date: sitter.bookingDate,
        end_booking_date: sitter.endBookingDate,
        start_time: sitter.startTime,
        end_time: sitter.endTime
      },
      preview: {
        name: sitter.name,
        serial: sitter.serial,
        city: sitter.city,
        rate: sitter.rate,
        availabilityCurrent: sitter.availabilityCurrent
      }
    }))
  }));
}

function CountLine({ label, value }: { label: string; value: number }) {
  return (
    <p className="text-[13px] leading-snug">
      <span className="text-current/70">{label}</span> <span className="font-bold tabular-nums">{value}</span>
    </p>
  );
}

export function ParentActiveSearchBroadcasts({ fixture }: { fixture?: ParentActiveSearchBroadcastFixture[] }) {
  const router = useRouter();
  const { user } = useAuth();
  const parentId = fixture ? "preview" : user?.id ?? null;
  const [cards, setCards] = useState<ActiveCard[] | null>(fixture ? fixtureCards(fixture) : null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    if (fixture || !parentId) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setLoadError("לא ניתן לטעון את הפניות הפעילות.");
      return;
    }
    const nowIso = new Date().toISOString();
    const { data: broadcasts, error: broadcastError } = await supabase
      .from("search_broadcasts")
      .select("id, criteria, expires_at, created_at")
      .eq("parent_id", parentId)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false });
    if (broadcastError) {
      setLoadError("לא ניתן לטעון את הפניות הפעילות.");
      return;
    }
    const open = ((broadcasts ?? []) as { id?: string; criteria?: ParentSearchBroadcastCriteria | null; expires_at?: string }[])
      .filter((row) => {
        const expires = Date.parse(String(row.expires_at ?? ""));
        return typeof row.id === "string" && Number.isFinite(expires) && expires > Date.now();
      });
    if (open.length === 0) {
      setCards([]);
      setLoadError(null);
      return;
    }
    const ids = open.map((row) => String(row.id));
    const [recipientResult, responseResult] = await Promise.all([
      supabase.from("search_broadcast_recipients").select("broadcast_id, sitter_id").in("broadcast_id", ids),
      supabase.from("search_broadcast_responses").select("broadcast_id, sitter_id, decision").in("broadcast_id", ids)
    ]);
    if (recipientResult.error || responseResult.error) {
      setLoadError("לא ניתן לטעון את הפניות הפעילות.");
      return;
    }
    const recipientRows = (recipientResult.data ?? []) as { broadcast_id?: string; sitter_id?: string }[];
    const responseRows = (responseResult.data ?? []) as { broadcast_id?: string; sitter_id?: string; decision?: string }[];
    const next = open.map((row) => {
      const id = String(row.id);
      const facts = parentSearchBroadcastFacts(row.criteria ?? null);
      const counts = summarizeParentSearchBroadcastResponses({
        recipientIds: recipientRows.filter((recipient) => recipient.broadcast_id === id).map((recipient) => String(recipient.sitter_id ?? "")),
        responses: responseRows
          .filter((response) => response.broadcast_id === id)
          .map((response) => ({
            sitterId: String(response.sitter_id ?? ""),
            decision: String(response.decision ?? "")
          }))
      });
      return {
        id,
        city: facts.city,
        dateLabel: facts.dateLabel,
        hoursLabel: facts.hoursLabel,
        recipientCount: counts.recipientCount,
        interestedCount: counts.interestedCount,
        declinedCount: counts.declinedCount,
        awaitingCount: counts.awaitingCount,
        interested: counts.interestedSitterIds.map((sitterId) => ({
          sitterId,
          payload: {
            broadcast_id: id,
            sitter_id: sitterId,
            decision: "interested",
            booking_date: facts.bookingDate,
            end_booking_date: facts.endBookingDate,
            start_time: facts.startTime,
            end_time: facts.endTime
          }
        }))
      } satisfies ActiveCard;
    });
    setCards(next);
    setLoadError(null);
  }, [fixture, parentId]);

  useEffect(() => {
    if (fixture) return;
    void load();
  }, [fixture, load, reloadKey]);

  useEffect(() => {
    if (fixture) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") setReloadKey((current) => current + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [fixture]);

  async function cancelBroadcast(broadcastId: string) {
    if (cancellingId) return;
    if (fixture) {
      setCards((current) => (current ?? []).filter((card) => card.id !== broadcastId));
      setConfirmId(null);
      setOpenId((current) => (current === broadcastId ? null : current));
      return;
    }
    setCancellingId(broadcastId);
    setCancelError(null);
    try {
      const response = await fetch("/api/parent/search-broadcast/cancel", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ broadcastId })
      });
      if (!response.ok) {
        setCancelError("לא ניתן לבטל את הפנייה כרגע.");
        return;
      }
      setConfirmId(null);
      setOpenId((current) => (current === broadcastId ? null : current));
      setReloadKey((current) => current + 1);
    } catch {
      setCancelError("לא ניתן לבטל את הפנייה כרגע.");
    } finally {
      setCancellingId(null);
    }
  }

  if (!parentId) return null;
  if (loadError) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-white px-3 py-3 text-right text-sm text-rose-800" dir="rtl" role="alert">
        {loadError}
      </section>
    );
  }
  if (!cards || cards.length === 0) return null;

  return (
    <div className="space-y-1.5" data-parent-active-search-broadcasts dir="rtl">
      {cards.map((card) => {
        const responsesOpen = openId === card.id;
        const confirming = confirmId === card.id;
        return (
          <section
            key={card.id}
            data-parent-active-search-broadcast={card.id}
            className="rounded-2xl border border-[#001F3F]/15 bg-white px-3 py-2.5 text-right text-[#001F3F] shadow-sm"
          >
            <h2 className="text-sm font-bold leading-snug">פנייה פעילה לבייביסיטריות</h2>
            <div className="mt-1.5 space-y-0.5 text-[13px] leading-snug">
              {card.city ? <p>עיר: {card.city}</p> : null}
              {card.dateLabel ? <p>תאריך: {card.dateLabel}</p> : null}
              {card.hoursLabel ? <p className="tabular-nums">שעות: {card.hoursLabel}</p> : null}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
              <CountLine label="נמענות" value={card.recipientCount} />
              <CountLine label="מעוניינות" value={card.interestedCount} />
              <CountLine label="לא רלוונטי" value={card.declinedCount} />
              <CountLine label="ממתינות" value={card.awaitingCount} />
            </div>
            <div className="mt-2 grid gap-1.5">
              <button
                type="button"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#001F3F] px-3 text-sm font-bold text-white"
                aria-expanded={responsesOpen}
                onClick={() => {
                  setConfirmId(null);
                  setOpenId((current) => (current === card.id ? null : card.id));
                }}
              >
                צפייה בתגובות
              </button>
              {confirming ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-[13px] leading-snug">
                  <p>לבטל את הפנייה? הבייביסיטריות יקבלו הודעה שאין צורך להגיב.</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#001F3F] px-2 text-sm font-bold text-white disabled:opacity-60"
                      disabled={cancellingId === card.id}
                      onClick={() => void cancelBroadcast(card.id)}
                    >
                      אישור הביטול
                    </button>
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#001F3F]/20 px-2 text-sm font-semibold"
                      onClick={() => setConfirmId(null)}
                    >
                      השארה
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#001F3F]/20 px-3 text-sm font-bold"
                  onClick={() => {
                    setCancelError(null);
                    setConfirmId(card.id);
                  }}
                >
                  ביטול הפנייה
                </button>
              )}
            </div>
            {cancelError && confirming ? (
              <p className="mt-1 text-[12px] text-rose-700" role="alert">
                {cancelError}
              </p>
            ) : null}
            {responsesOpen ? (
              <div className="mt-2 space-y-1.5">
                {card.interested.length === 0 ? (
                  <p className="text-[13px] leading-snug text-current/75">עדיין אין בייביסיטריות שציינו שהן מעוניינות.</p>
                ) : (
                  card.interested.map((sitter) => (
                    <SearchBroadcastInterestNotice
                      key={sitter.sitterId}
                      payload={sitter.payload}
                      embedded
                      preview={sitter.preview}
                      onDismiss={() => undefined}
                      onNavigate={(href) => router.push(href)}
                    />
                  ))
                )}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
