import type { SupabaseClient } from "@supabase/supabase-js";
import { MESSAGES_TABLE } from "@/lib/chat/constants";
import {
  BOOKING_CHAT_HIDES_TABLE,
  INQUIRY_CHAT_HIDES_TABLE,
  isConversationHiddenForUser,
  laterActivityAt
} from "@/lib/chat/chat-visibility";
import { INQUIRY_MESSAGES_TABLE } from "@/lib/inquiries/thread";
import { isPostgrestSchemaDriftError, readSupabaseErrorMessage } from "@/lib/supabase/postgrest-schema";

type HideLoad = { hides: Map<string, string>; unavailable: boolean };

async function loadOwnHides(
  supabase: SupabaseClient,
  table: typeof BOOKING_CHAT_HIDES_TABLE | typeof INQUIRY_CHAT_HIDES_TABLE,
  idColumn: "booking_id" | "inquiry_id",
  userId: string
): Promise<HideLoad> {
  const uid = userId.trim();
  const hides = new Map<string, string>();
  if (!uid) return { hides, unavailable: false };

  const { data, error } = await supabase.from(table).select(`${idColumn}, hidden_at`).eq("user_id", uid);
  if (error) {
    const message = readSupabaseErrorMessage(error);
    if (!isPostgrestSchemaDriftError(message)) {
      console.warn(`[chat-hide] ${table}:`, message);
    }
    return { hides, unavailable: true };
  }

  for (const row of data ?? []) {
    const record = row as Record<string, unknown>;
    const id = String(record[idColumn] ?? "").trim();
    const hiddenAt = String(record.hidden_at ?? "").trim();
    if (id && hiddenAt) hides.set(id, hiddenAt);
  }
  return { hides, unavailable: false };
}

function earliestHide(hides: ReadonlyMap<string, string>, ids: readonly string[]): string {
  let earliest = "";
  for (const id of ids) {
    const hiddenAt = hides.get(id);
    if (!hiddenAt) continue;
    if (!earliest || Date.parse(hiddenAt) < Date.parse(earliest)) earliest = hiddenAt;
  }
  return earliest;
}

/**
 * Latest activity after the earliest relevant hide.
 * Null means the lookup failed and callers should keep the unfiltered count.
 */
async function newerActivityById(
  supabase: SupabaseClient,
  table: typeof MESSAGES_TABLE | typeof INQUIRY_MESSAGES_TABLE,
  idColumn: "booking_id" | "inquiry_id",
  ids: string[],
  newerThan: string
): Promise<Map<string, string> | null> {
  if (ids.length === 0 || !newerThan) return new Map();
  const { data, error } = await supabase
    .from(table)
    .select(`${idColumn}, created_at`)
    .in(idColumn, ids)
    .gt("created_at", newerThan)
    .order("created_at", { ascending: false });
  if (error) return null;

  const latest = new Map<string, string>();
  for (const row of data ?? []) {
    const record = row as Record<string, unknown>;
    const id = String(record[idColumn] ?? "").trim();
    const createdAt = String(record.created_at ?? "").trim();
    if (id && createdAt && !latest.has(id)) latest.set(id, createdAt);
  }
  return latest;
}

export function bookingIdsCountingAsUnread(
  unreadRows: readonly { bookingId: string; createdAt: string }[],
  hides: ReadonlyMap<string, string>,
  newerActivity: ReadonlyMap<string, string>
): string[] {
  const unreadLatest = new Map<string, string>();
  for (const row of unreadRows) {
    const bookingId = row.bookingId.trim();
    if (!bookingId) continue;
    const prev = unreadLatest.get(bookingId);
    if (!prev || Date.parse(row.createdAt) > Date.parse(prev)) unreadLatest.set(bookingId, row.createdAt);
  }

  const visible: string[] = [];
  for (const [bookingId, unreadAt] of unreadLatest) {
    const hiddenAt = hides.get(bookingId);
    if (!hiddenAt) {
      visible.push(bookingId);
      continue;
    }
    const activityAt = laterActivityAt(unreadAt, newerActivity.get(bookingId));
    if (!isConversationHiddenForUser(hiddenAt, activityAt)) visible.push(bookingId);
  }
  return visible;
}

export function countNotificationsForVisibleInquiries(
  notes: readonly { inquiryId: string; createdAt: string }[],
  hides: ReadonlyMap<string, string>,
  lastActivityByInquiry: ReadonlyMap<string, string>
): number {
  let count = 0;
  for (const note of notes) {
    const inquiryId = note.inquiryId.trim();
    if (!inquiryId || !hides.has(inquiryId)) {
      count += 1;
      continue;
    }
    const activityAt = laterActivityAt(lastActivityByInquiry.get(inquiryId), note.createdAt);
    if (!isConversationHiddenForUser(hides.get(inquiryId), activityAt)) count += 1;
  }
  return count;
}

/** Booking ids that still contribute to the hider's unread badge. */
export async function visibleUnreadBookingIds(
  supabase: SupabaseClient,
  userId: string,
  rows: readonly { bookingId: string; createdAt: string }[]
): Promise<string[]> {
  const present = rows.filter((row) => row.bookingId.trim());
  const ids = [...new Set(present.map((row) => row.bookingId.trim()))];
  if (ids.length === 0) return [];

  const { hides, unavailable } = await loadOwnHides(supabase, BOOKING_CHAT_HIDES_TABLE, "booking_id", userId);
  if (unavailable || hides.size === 0) return ids;

  const candidates = ids.filter((id) => hides.has(id));
  if (candidates.length === 0) return ids;

  const newer = await newerActivityById(
    supabase,
    MESSAGES_TABLE,
    "booking_id",
    candidates,
    earliestHide(hides, candidates)
  );
  if (!newer) return ids;
  return bookingIdsCountingAsUnread(present, hides, newer);
}

/** Unread introductory-inquiry notifications that still belong on the hider's badge. */
export async function countVisibleIntroductoryInquiryNotifications(
  supabase: SupabaseClient,
  userId: string,
  notes: readonly { inquiryId: string; createdAt: string }[]
): Promise<number> {
  if (notes.length === 0) return 0;
  const { hides, unavailable } = await loadOwnHides(supabase, INQUIRY_CHAT_HIDES_TABLE, "inquiry_id", userId);
  if (unavailable || hides.size === 0) return notes.length;

  const candidates = [
    ...new Set(notes.map((note) => note.inquiryId.trim()).filter((id) => id && hides.has(id)))
  ];
  let activity = new Map<string, string>();
  if (candidates.length > 0) {
    const fromMessages = await newerActivityById(
      supabase,
      INQUIRY_MESSAGES_TABLE,
      "inquiry_id",
      candidates,
      earliestHide(hides, candidates)
    );
    if (fromMessages) {
      activity = fromMessages;
    } else {
      for (const note of notes) {
        const inquiryId = note.inquiryId.trim();
        if (!candidates.includes(inquiryId)) continue;
        const prev = activity.get(inquiryId);
        if (!prev || Date.parse(note.createdAt) > Date.parse(prev)) activity.set(inquiryId, note.createdAt);
      }
    }
  }
  return countNotificationsForVisibleInquiries(notes, hides, activity);
}
