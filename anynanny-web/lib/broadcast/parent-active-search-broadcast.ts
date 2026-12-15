import { searchBroadcastNoticeDetails } from "@/lib/broadcast/search-broadcast";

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
