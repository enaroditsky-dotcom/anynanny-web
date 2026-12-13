import {
  MANUAL_PAYMENT_CONFIRMED_NOTIFICATION,
  parentReportedPaidByMethodCopy
} from "@/lib/billing/manual-payment-ui";
import { favoriteSitterNotificationBody } from "@/lib/favorites/parent-favorite-rules";
import { BROADCAST_TALKS_HREF } from "@/lib/broadcast/system-talks";
import { broadcastQuestionHref, broadcastQuestionIdFromPayload } from "@/lib/broadcast/question-link";
import {
  isCanonicalNotificationKind,
  notificationHrefForKind,
  type CanonicalNotificationPayload
} from "@/lib/notifications/kinds";
import { DEFAULT_PUSH_TITLE } from "@/lib/push/constants";

export type PrivacySafePushPayload = {
  title: string;
  body: string;
  url: string;
  notificationId: string;
  kind: string;
  badge?: number;
};

const KIND_BODY: Record<string, string> = {
  booking_request: "יש לך בקשת משמרת חדשה",
  booking_approved: "הנני אישרה את הבקשה שלך",
  booking_rejected: "עודכן סטטוס בקשת המשמרת",
  chat_message: "התקבלה הודעה חדשה ב-AnyNanny",
  broadcast_alert: "AnyNanny Now חדש באזור שלך",
  search_broadcast: "יש פנייה חדשה ממשפחה שחיפשה בייביסיטר",
  search_broadcast_response: "יש עדכון על פנייה מחיפוש",
  booking_cancellation_requested: "התקבלה בקשת ביטול למשמרת",
  booking_cancellation_approved: "עודכן סטטוס ביטול המשמרת",
  payment_required: "ממתין לך תשלום עבור המשמרת",
  payment_received: "התשלום עבור המשמרת התקבל",
  pending_no_response_reminder: "הבייביסיטר עדיין לא הגיבה לבקשתך. לסגור את הפנייה לבייביסיטרית?",
  booking_withdrawn_by_parent: "ההורה ביטל את בקשת המשמרת",
  pending_booking_expired: "הבייביסיטר לא הגיבה לפנייתך. הבקשה נסגרה.",
  shift_confirmed: "המשמרת אושרה בהצלחה",
  shift_end_reminder: "המשמרת מתוכננת להסתיים בעוד 30 דקות.",
  shift_cancelled_no_start: "המשמרת בוטלה אוטומטית מכיוון שלא אושרה התחלת המשמרת.",
  missed_shift_clarification: "המשמרת לא התקיימה. יש לבחור את הסיבה.",
  manual_payment_reported: "יש לאשר האם התשלום התקבל.",
  manual_payment_confirmed: MANUAL_PAYMENT_CONFIRMED_NOTIFICATION.body,
  manual_payment_denied: "הנני דיווחה שהתשלום טרם התקבל. יש להסדיר את התשלום לפני הזמנה חדשה.",
  manual_payment_resolved_reported: "יש לאשר האם התשלום התקבל.",
  confirm_start_required: "נדרש אישור הגעה למשמרת",
  confirm_end_required: "נדרש אישור סיום משמרת",
  rating_required: "נדרש דירוג למשמרת"
};

export function privacySafeBodyForKind(
  kind: string,
  payload?: CanonicalNotificationPayload | null
): string {
  if (kind === "manual_payment_reported") {
    const reported = parentReportedPaidByMethodCopy(payload?.payment_method);
    if (reported) return reported;
  }
  if (kind === "favorite_sitter_added") {
    return favoriteSitterNotificationBody(payload?.family_last_name);
  }
  if (kind === "admin_broadcast") return "יש לכם הודעה חדשה מ-AnyNanny";
  if (kind === "introductory_inquiry") return "יש עדכון לפניית היכרות";
  return KIND_BODY[kind] ?? "יש לכם עדכון חדש ב-AnyNanny";
}

export function pushHrefForKind(
  kind: string,
  role: "parent" | "sitter",
  payload: CanonicalNotificationPayload
): string {
  if (kind === "confirm_start_required" || kind === "confirm_end_required") {
    return "/session";
  }
  if (kind === "rating_required") {
    return role === "parent" ? "/parent/dashboard" : "/sitter/dashboard";
  }
  if (kind === "admin_broadcast") {
    const questionId = broadcastQuestionIdFromPayload(payload);
    if (questionId) return broadcastQuestionHref(questionId);
    return BROADCAST_TALKS_HREF;
  }
  if (isCanonicalNotificationKind(kind)) {
    return notificationHrefForKind(kind, role, payload);
  }
  return role === "parent" ? "/parent/dashboard" : "/sitter/dashboard";
}

export function buildPrivacySafePushPayload(input: {
  notificationId: string;
  kind: string;
  role: "parent" | "sitter";
  payload?: CanonicalNotificationPayload | null;
  badge?: number;
}): PrivacySafePushPayload {
  const kind = String(input.kind ?? "").trim();
  const href = pushHrefForKind(kind, input.role, input.payload ?? {});
  const url = href.startsWith("/") ? href : `/${href}`;
  const result: PrivacySafePushPayload = {
    title: DEFAULT_PUSH_TITLE,
    body: privacySafeBodyForKind(kind, input.payload ?? null),
    url,
    notificationId: String(input.notificationId ?? "").trim(),
    kind
  };
  if (typeof input.badge === "number" && Number.isFinite(input.badge)) {
    result.badge = Math.max(0, Math.floor(input.badge));
  }
  return result;
}
