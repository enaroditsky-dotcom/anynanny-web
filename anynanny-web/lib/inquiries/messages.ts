export const INQUIRY_BODY_MAX = 1000;

export function inquiryBodyError(body: string): string | null {
  const text = body.trim();
  if (text.length < 1 || text.length > INQUIRY_BODY_MAX) {
    return "יש לכתוב הודעה באורך של עד 1000 תווים.";
  }
  return null;
}

export function inquiryReasonMessage(reason: string | null | undefined): string {
  switch (reason) {
    case "duplicate_open":
      return "כבר נשלחה פנייה שממתינה לתשובה.";
    case "unverified_parent":
      return "פניית היכרות זמינה להורים מאומתים בלבד.";
    case "blocked":
      return "לא ניתן לשלוח פנייה.";
    case "suspended":
      return "לא ניתן להמשיך כרגע.";
    case "sitter_not_found":
      return "הבייביסיטרית אינה זמינה לפניות.";
    case "invalid":
      return "יש לכתוב הודעה באורך של עד 1000 תווים.";
    case "expired":
      return "הפנייה פגה ולא ניתן לענות עליה.";
    case "declined":
      return "הפנייה נדחתה ולא ניתן לשלוח הודעות חדשות.";
    case "cancelled":
      return "הפנייה בוטלה ולא ניתן לשלוח הודעות חדשות.";
    case "read_only":
      return "לא ניתן לשלוח הודעות חדשות בפנייה הזו.";
    case "daily_limit":
      return "אפשר לשלוח עד 8 פניות היכרות או בקשות משמרת ביום.";
    case "not_participant":
      return "הפנייה לא נמצאה.";
    case "not_authorized":
    case "not_parent":
      return "אין הרשאה לפעולה הזו.";
    default:
      return "לא ניתן להשלים את הפעולה.";
  }
}

export const INQUIRY_VIEWED_EVENT = "anynanny-inquiry-viewed";

export function inquiryConversationHref(
  role: "parent" | "sitter",
  inquiryId?: string | null
): string {
  const base = role === "sitter" ? "/sitter/messages" : "/parent/messages";
  const id = String(inquiryId ?? "").trim();
  if (!id) return base;
  return `${base}?inquiry=${encodeURIComponent(id)}`;
}

/**
 * Open inquiries accept replies until expires_at.
 * Acknowledged inquiries stay writable after expires_at: the status can
 * leave "open" only once, and expiry is not a transition from acknowledged.
 * Declined, cancelled, and expired inquiries are read-only.
 */
export function inquiryThreadWritable(
  status: string | null | undefined,
  expiresAt: string | null | undefined,
  nowMs = Date.now()
): boolean {
  const normalized = String(status ?? "").trim();
  if (normalized === "acknowledged") return true;
  if (normalized !== "open") return false;
  const expiresMs = Date.parse(String(expiresAt ?? ""));
  return Number.isFinite(expiresMs) && nowMs < expiresMs;
}

export type InquiryStatus = "open" | "acknowledged" | "declined" | "cancelled" | "expired";

export type OwnInquiry = {
  id: string;
  status: InquiryStatus;
  body: string;
  createdAt: string;
  expiresAt: string;
  sitterId: string;
  counterpartName: string | null;
  counterpartPublicId: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unread: boolean;
};

export type InquiryInboxRow = {
  id: string;
  status: InquiryStatus;
  body: string;
  createdAt: string;
  expiresAt: string;
  counterpartName: string | null;
  counterpartPublicId: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unread: boolean;
};

export function inquiryInboxSection(status: InquiryStatus): "active" | "past" {
  return status === "open" || status === "acknowledged" ? "active" : "past";
}

export function inquiryActivityAt(row: Pick<InquiryInboxRow, "lastMessageAt" | "createdAt">): string {
  return row.lastMessageAt?.trim() || row.createdAt;
}

export function inquiryPreview(row: Pick<InquiryInboxRow, "lastMessagePreview" | "body">): string {
  const latest = row.lastMessagePreview?.trim();
  if (latest) return latest;
  return row.body.trim();
}

const STATUSES = new Set<InquiryStatus>(["open", "acknowledged", "declined", "cancelled", "expired"]);

const INQUIRY_STATUS_RANK: Record<InquiryStatus, number> = {
  open: 0,
  acknowledged: 1,
  declined: 2,
  cancelled: 3,
  expired: 4
};

/** Prefer an inquiry that still blocks a duplicate, then the latest row. */
export function relevantInquiryStatusForSitter(
  rows: readonly { sitterId?: string | null; status?: string | null; createdAt?: string | null }[],
  sitterId: string
): InquiryStatus | null {
  const target = sitterId.trim();
  const matches = rows.filter((row) => String(row.sitterId ?? "").trim() === target && STATUSES.has(String(row.status ?? "") as InquiryStatus));
  if (matches.length === 0) return null;
  const chosen = [...matches].sort((left, right) => {
    const rank =
      INQUIRY_STATUS_RANK[left.status as InquiryStatus] - INQUIRY_STATUS_RANK[right.status as InquiryStatus];
    if (rank !== 0) return rank;
    return String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? ""));
  })[0];
  return chosen.status as InquiryStatus;
}

export function selectRelevantOwnInquiry(rows: readonly OwnInquiry[], sitterId: string): OwnInquiry | null {
  const matches = rows.filter((row) => row.sitterId === sitterId);
  if (matches.length === 0) return null;
  return [...matches].sort((left, right) => {
    const rank = INQUIRY_STATUS_RANK[left.status] - INQUIRY_STATUS_RANK[right.status];
    if (rank !== 0) return rank;
    return String(right.createdAt).localeCompare(String(left.createdAt));
  })[0];
}

export function parseOwnInquiry(value: unknown): OwnInquiry | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = String(row.id ?? "").trim();
  const sitterId = String(row.sitter_id ?? "").trim();
  const status = String(row.status ?? "").trim();
  if (!id || !sitterId || !STATUSES.has(status as InquiryStatus)) return null;
  return {
    id,
    status: status as InquiryStatus,
    body: String(row.body ?? ""),
    createdAt: String(row.created_at ?? ""),
    expiresAt: String(row.expires_at ?? ""),
    sitterId,
    counterpartName: row.counterpart_name == null ? null : String(row.counterpart_name).trim() || null,
    counterpartPublicId:
      row.counterpart_public_id == null ? null : String(row.counterpart_public_id).trim() || null,
    lastMessageAt: row.last_message_at == null ? null : String(row.last_message_at).trim() || null,
    lastMessagePreview:
      row.last_message_preview == null ? null : String(row.last_message_preview).trim() || null,
    unread: row.unread === true
  };
}

function optionalText(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text || null;
}

export function parseInquiryInboxPayload(value: unknown): InquiryInboxRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = String(row.id ?? "").trim();
  const status = String(row.status ?? "").trim();
  if (!id || !STATUSES.has(status as InquiryStatus)) return null;
  return {
    id,
    status: status as InquiryStatus,
    body: String(row.body ?? ""),
    createdAt: String(row.createdAt ?? ""),
    expiresAt: String(row.expiresAt ?? ""),
    counterpartName: optionalText(row.counterpartName),
    counterpartPublicId: optionalText(row.counterpartPublicId),
    lastMessageAt: optionalText(row.lastMessageAt),
    lastMessagePreview: optionalText(row.lastMessagePreview),
    unread: row.unread === true
  };
}
