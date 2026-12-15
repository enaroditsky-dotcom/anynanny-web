import type { SupabaseClient } from "@supabase/supabase-js";
import { searchBroadcastNoticeDetails } from "@/lib/broadcast/search-broadcast";

export const PARENT_ACTIVE_SEARCH_BROADCASTS_ANCHOR = "parent-active-search-broadcasts";

export type ParentSearchBroadcastCriteria = {
  search_city?: unknown;
  start_time?: unknown;
  end_time?: unknown;
};

export type ParentSearchBroadcastFacts = {
  city: string | null;
  dateLabel: string | null;
  hoursLabel: string | null;
  bookingDate: string | null;
  endBookingDate: string | null;
  startTime: string | null;
  endTime: string | null;
};

export type ParentSearchBroadcastCounts = {
  recipientCount: number;
  interestedCount: number;
  declinedCount: number;
  awaitingCount: number;
  interestedSitterIds: string[];
};

function jerusalemParts(iso: string): { dateIso: string; clock: string } | null {
  const normalized = iso.trim().replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const stamp = Date.parse(normalized);
  if (!Number.isFinite(stamp)) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date(stamp));
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const year = read("year");
  const month = read("month");
  const day = read("day");
  const hour = read("hour");
  const minute = read("minute");
  if (!year || !month || !day || !hour || !minute) return null;
  return { dateIso: `${year}-${month}-${day}`, clock: `${hour}:${minute}` };
}

/** City, date, and hours from the stored search criteria. Missing fields stay empty. */
export function parentSearchBroadcastFacts(criteria: ParentSearchBroadcastCriteria | null | undefined): ParentSearchBroadcastFacts {
  const start = jerusalemParts(String(criteria?.start_time ?? ""));
  const end = jerusalemParts(String(criteria?.end_time ?? ""));
  const details = searchBroadcastNoticeDetails({
    city: criteria?.search_city == null ? null : String(criteria.search_city),
    booking_date: start?.dateIso ?? null,
    start_time: start?.clock ?? null,
    end_time: end?.clock ?? null
  });
  const hoursLabel = details.start || details.end ? [details.start, details.end].filter(Boolean).join("–") : null;
  return {
    city: details.city,
    dateLabel: details.date,
    hoursLabel,
    bookingDate: start && details.date ? start.dateIso : null,
    endBookingDate: end && details.end ? end.dateIso : start && details.date ? start.dateIso : null,
    startTime: details.start,
    endTime: details.end
  };
}

/**
 * Counts only recipient rows and responses for those recipients.
 * Awaiting is recipients who have no interested or declined row.
 */
export function summarizeParentSearchBroadcastResponses(input: {
  recipientIds: readonly string[];
  responses: readonly { sitterId: string; decision: string }[];
}): ParentSearchBroadcastCounts {
  const recipients = new Set(input.recipientIds.map((id) => id.trim()).filter((id) => id.length > 0));
  const seen = new Set<string>();
  const interestedSitterIds: string[] = [];
  let interestedCount = 0;
  let declinedCount = 0;
  for (const response of input.responses) {
    const sitterId = response.sitterId.trim();
    if (!sitterId || !recipients.has(sitterId) || seen.has(sitterId)) continue;
    seen.add(sitterId);
    if (response.decision === "interested") {
      interestedCount += 1;
      interestedSitterIds.push(sitterId);
    } else if (response.decision === "declined") {
      declinedCount += 1;
    }
  }
  const recipientCount = recipients.size;
  return {
    recipientCount,
    interestedCount,
    declinedCount,
    awaitingCount: Math.max(0, recipientCount - interestedCount - declinedCount),
    interestedSitterIds
  };
}

export type ParentActiveSearchBroadcastRecord = {
  id: string;
  city: string | null;
  dateLabel: string | null;
  hoursLabel: string | null;
  recipientCount: number;
  interestedCount: number;
  declinedCount: number;
  awaitingCount: number;
  interestedSitterIds: string[];
  bookingDate: string | null;
  endBookingDate: string | null;
  startTime: string | null;
  endTime: string | null;
};

/** Open broadcasts owned by this parent. RLS still limits the rows. */
export async function fetchParentActiveSearchBroadcasts(
  supabase: SupabaseClient,
  parentId: string
): Promise<{ broadcasts: ParentActiveSearchBroadcastRecord[]; error: string | null }> {
  const nowIso = new Date().toISOString();
  const { data: broadcasts, error: broadcastError } = await supabase
    .from("search_broadcasts")
    .select("id, criteria, expires_at, created_at")
    .eq("parent_id", parentId)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false });
  if (broadcastError) return { broadcasts: [], error: broadcastError.message };
  const open = ((broadcasts ?? []) as {
    id?: string;
    criteria?: ParentSearchBroadcastCriteria | null;
    expires_at?: string;
  }[]).filter((row) => {
    const expires = Date.parse(String(row.expires_at ?? ""));
    return typeof row.id === "string" && Number.isFinite(expires) && expires > Date.now();
  });
  if (open.length === 0) return { broadcasts: [], error: null };
  const ids = open.map((row) => String(row.id));
  const [recipientResult, responseResult] = await Promise.all([
    supabase.from("search_broadcast_recipients").select("broadcast_id, sitter_id").in("broadcast_id", ids),
    supabase.from("search_broadcast_responses").select("broadcast_id, sitter_id, decision").in("broadcast_id", ids)
  ]);
  if (recipientResult.error || responseResult.error) {
    return { broadcasts: [], error: recipientResult.error?.message || responseResult.error?.message || "load failed" };
  }
  const recipientRows = (recipientResult.data ?? []) as { broadcast_id?: string; sitter_id?: string }[];
  const responseRows = (responseResult.data ?? []) as { broadcast_id?: string; sitter_id?: string; decision?: string }[];
  return {
    error: null,
    broadcasts: open.map((row) => {
      const id = String(row.id);
      const facts = parentSearchBroadcastFacts(row.criteria ?? null);
      const counts = summarizeParentSearchBroadcastResponses({
        recipientIds: recipientRows
          .filter((recipient) => recipient.broadcast_id === id)
          .map((recipient) => String(recipient.sitter_id ?? "")),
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
        interestedSitterIds: counts.interestedSitterIds,
        bookingDate: facts.bookingDate,
        endBookingDate: facts.endBookingDate,
        startTime: facts.startTime,
        endTime: facts.endTime
      };
    })
  };
}
