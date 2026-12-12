import type { SupabaseClient } from "@supabase/supabase-js";
import { MESSAGES_TABLE, NOTIFICATIONS_TABLE } from "@/lib/chat/constants";
import {
  countVisibleIntroductoryInquiryNotifications,
  visibleUnreadBookingIds
} from "@/lib/chat/hidden-unread";
import { computeAppBadgeCount } from "@/lib/push/badge";
import { isPostgrestMissingColumnError, readSupabaseErrorMessage } from "@/lib/supabase/postgrest-schema";

export async function countUnreadNonChatNotifications(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const uid = userId.trim();
  if (!uid) return 0;
  const { count, error } = await supabase
    .from(NOTIFICATIONS_TABLE)
    .select("id", { count: "exact", head: true })
    .eq("user_id", uid)
    .is("read_at", null)
    .neq("kind", "chat_message")
    .neq("kind", "introductory_inquiry");
  if (error) {
    const message = readSupabaseErrorMessage(error);
    if (!isPostgrestMissingColumnError(message, "read_at")) {
      console.warn("[push-badge] unread notifications:", message);
    }
    return 0;
  }

  const { data: inquiryNotes, error: inquiryError } = await supabase
    .from(NOTIFICATIONS_TABLE)
    .select("payload, created_at")
    .eq("user_id", uid)
    .eq("kind", "introductory_inquiry")
    .is("read_at", null);
  if (inquiryError) {
    const message = readSupabaseErrorMessage(inquiryError);
    if (!isPostgrestMissingColumnError(message, "read_at")) {
      console.warn("[push-badge] unread inquiry notifications:", message);
    }
    const { count: inquiryFallback } = await supabase
      .from(NOTIFICATIONS_TABLE)
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .eq("kind", "introductory_inquiry")
      .is("read_at", null);
    return (count ?? 0) + (inquiryFallback ?? 0);
  }

  const notes = (Array.isArray(inquiryNotes) ? inquiryNotes : []).map((row) => {
    const payload = (row as { payload?: { inquiry_id?: unknown } }).payload;
    return {
      inquiryId: String(payload?.inquiry_id ?? "").trim(),
      createdAt: String((row as { created_at?: string }).created_at ?? "").trim()
    };
  });
  const inquiryCount = await countVisibleIntroductoryInquiryNotifications(supabase, uid, notes);
  return (count ?? 0) + inquiryCount;
}

export async function countDistinctUnreadIncomingChatBookings(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const uid = userId.trim();
  if (!uid) return 0;
  const { data, error } = await supabase
    .from(MESSAGES_TABLE)
    .select("booking_id, created_at")
    .neq("sender_id", uid)
    .is("read_at", null);
  if (error) {
    const message = readSupabaseErrorMessage(error);
    if (!isPostgrestMissingColumnError(message, "read_at")) {
      console.warn("[push-badge] unread chats:", message);
    }
    return 0;
  }
  const rows = (Array.isArray(data) ? data : [])
    .map((row) => ({
      bookingId: String((row as { booking_id?: string }).booking_id ?? "").trim(),
      createdAt: String((row as { created_at?: string }).created_at ?? "").trim()
    }))
    .filter((row) => row.bookingId);
  const visible = await visibleUnreadBookingIds(supabase, uid, rows);
  return visible.length;
}

export async function loadAppBadgeCount(supabase: SupabaseClient, userId: string): Promise<number> {
  const [unreadNonChatNotifications, distinctUnreadIncomingChatBookings] = await Promise.all([
    countUnreadNonChatNotifications(supabase, userId),
    countDistinctUnreadIncomingChatBookings(supabase, userId)
  ]);
  return computeAppBadgeCount({
    unreadNonChatNotifications,
    distinctUnreadIncomingChatBookings
  });
}
