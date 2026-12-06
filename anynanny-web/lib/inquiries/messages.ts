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
    case "not_participant":
      return "הפנייה לא נמצאה.";
    case "not_authorized":
    case "not_parent":
      return "אין הרשאה לפעולה הזו.";
    default:
      return "לא ניתן להשלים את הפעולה.";
  }
}

export type InquiryStatus = "open" | "acknowledged" | "declined" | "expired";

export type OwnInquiry = {
  id: string;
  status: InquiryStatus;
  body: string;
  createdAt: string;
  expiresAt: string;
  sitterId: string;
  counterpartName: string | null;
};

const STATUSES = new Set<InquiryStatus>(["open", "acknowledged", "declined", "expired"]);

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
    counterpartName: row.counterpart_name == null ? null : String(row.counterpart_name).trim() || null
  };
}
