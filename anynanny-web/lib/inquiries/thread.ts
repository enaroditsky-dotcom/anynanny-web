import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeFetchedChatMessages } from "@/lib/chat/message-list";

export const LIST_INQUIRY_MESSAGES_RPC = "list_inquiry_messages";
export const SEND_INQUIRY_MESSAGE_RPC = "send_inquiry_message";
export const MARK_INQUIRY_MESSAGES_READ_RPC = "mark_inquiry_messages_read";
export const INQUIRY_MESSAGES_TABLE = "inquiry_messages";

export type InquiryMessageRow = {
  id: string;
  inquiry_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  read_at?: string | null;
};

export type InquiryThreadState = {
  ok: boolean;
  reason: string | null;
  status: string | null;
  writable: boolean;
  messages: InquiryMessageRow[];
};

function coerceTimestamp(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  return new Date().toISOString();
}

export function normalizeInquiryMessageRow(value: unknown): InquiryMessageRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = String(row.id ?? "").trim();
  const inquiryId = String(row.inquiry_id ?? "").trim();
  const senderId = String(row.sender_id ?? "").trim();
  if (!id || !inquiryId || !senderId) return null;
  const readAt = row.read_at == null || row.read_at === "" ? null : String(row.read_at);
  return {
    id,
    inquiry_id: inquiryId,
    sender_id: senderId,
    content: typeof row.content === "string" ? row.content : String(row.content ?? ""),
    created_at: coerceTimestamp(row.created_at),
    read_at: readAt
  };
}

export function appendInquiryMessage(
  current: InquiryMessageRow[],
  incoming: InquiryMessageRow,
  inquiryId?: string
): InquiryMessageRow[] {
  if (!incoming.id) return current;
  if (inquiryId && incoming.inquiry_id !== inquiryId) return current;
  if (current.some((row) => row.id === incoming.id)) return current;
  return [...current, incoming];
}

export function mergeInquiryMessages(
  fetched: InquiryMessageRow[],
  live: InquiryMessageRow[]
): InquiryMessageRow[] {
  return mergeFetchedChatMessages(fetched, live);
}

function emptyThread(reason: string | null): InquiryThreadState {
  return { ok: false, reason, status: null, writable: false, messages: [] };
}

export function parseInquiryThreadState(value: unknown): InquiryThreadState {
  if (!value || typeof value !== "object") return emptyThread("invalid");
  const row = value as Record<string, unknown>;
  const ok = row.ok === true;
  const reason = row.reason == null ? null : String(row.reason);
  const status = row.status == null ? null : String(row.status);
  const messages = Array.isArray(row.messages)
    ? row.messages.map(normalizeInquiryMessageRow).filter((item): item is InquiryMessageRow => Boolean(item))
    : [];
  if (!ok) return { ok: false, reason, status, writable: false, messages: [] };
  return { ok: true, reason: null, status, writable: row.writable === true, messages };
}

export async function fetchInquiryThread(
  supabase: SupabaseClient,
  inquiryId: string
): Promise<{ thread: InquiryThreadState; error: string | null }> {
  const { data, error } = await supabase.rpc(LIST_INQUIRY_MESSAGES_RPC, {
    p_inquiry_id: inquiryId
  });
  if (error) return { thread: emptyThread("unavailable"), error: error.message };
  return { thread: parseInquiryThreadState(data), error: null };
}

export async function sendInquiryMessage(
  supabase: SupabaseClient,
  inquiryId: string,
  content: string
): Promise<{ message: InquiryMessageRow | null; reason: string | null; error: string | null }> {
  const trimmed = content.trim();
  if (!trimmed) return { message: null, reason: "invalid", error: "הודעה ריקה" };
  const { data, error } = await supabase.rpc(SEND_INQUIRY_MESSAGE_RPC, {
    p_inquiry_id: inquiryId,
    p_body: trimmed
  });
  if (error) return { message: null, reason: null, error: error.message };
  const row = (data ?? {}) as Record<string, unknown>;
  if (row.ok !== true) {
    return { message: null, reason: String(row.reason ?? "read_only"), error: null };
  }
  const message = normalizeInquiryMessageRow({
    id: row.message_id,
    inquiry_id: row.inquiry_id ?? inquiryId,
    sender_id: row.sender_id,
    content: row.content ?? trimmed,
    created_at: new Date().toISOString()
  });
  return { message, reason: null, error: null };
}

export async function markInquiryMessagesRead(
  supabase: SupabaseClient,
  inquiryId: string
): Promise<void> {
  await supabase.rpc(MARK_INQUIRY_MESSAGES_READ_RPC, { p_inquiry_id: inquiryId });
}
