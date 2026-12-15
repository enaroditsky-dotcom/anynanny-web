import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAnsweredBroadcastQuestionIds } from "@/lib/broadcast/question-answer";
import { broadcastQuestionIdFromPayload, omitAnsweredBroadcastQuestions } from "@/lib/broadcast/question-link";
import {
  ORDINARY_BROADCAST_CARD_LIMIT,
  ordinaryAdminBroadcastsForReplay
} from "@/lib/broadcast/question-replay";
import { NOTIFICATIONS_TABLE } from "@/lib/chat/constants";
import { formatBookingSchedule } from "@/lib/bookings/sitter-pending-bookings";
import {
  notificationHrefForKind,
  type CanonicalNotificationKind,
  type CanonicalNotificationPayload
} from "@/lib/notifications/kinds";
import { openIntroductoryInquiryIdsForSitter } from "@/lib/inquiries/open-count";
import {
  introductoryInquiryId,
  isOpenIntroductoryInquiryNotification,
  selectActionableIntroductoryInquiryNotifications
} from "@/lib/notifications/introductory-inquiry-notifications";
import {
  isOperationalCardsSuppressedRoute,
  isSearchBroadcastExemptFromOperationalCardSuppression
} from "@/lib/notifications/operational-card-routes";
import { readSupabaseErrorMessage } from "@/lib/supabase/postgrest-schema";
import {
  SEARCH_BROADCAST_CANCELLED_BODY,
  SEARCH_BROADCAST_CANCELLED_TITLE,
  SEARCH_BROADCAST_DECLINED_ACTION,
  SEARCH_BROADCAST_DECLINED_BODY,
  SEARCH_BROADCAST_DECLINED_TITLE,
  SEARCH_BROADCAST_INCOMING_BODY,
  SEARCH_BROADCAST_INCOMING_TITLE,
  SEARCH_BROADCAST_INTEREST_BODY,
  SEARCH_BROADCAST_INTEREST_TITLE
} from "@/lib/broadcast/search-broadcast";

/** Booking/cancellation coordination events. */
export const COORDINATION_NOTIFICATION_KINDS = [
  "booking_request",
  "booking_approved",
  "booking_rejected",
  "booking_cancellation_requested",
  "booking_cancellation_approved",
  "pending_no_response_reminder",
  "booking_withdrawn_by_parent",
  "pending_booking_expired",
  "shift_confirmed"
] as const satisfies readonly CanonicalNotificationKind[];

/** Written operational kinds shown on the same global card host. */
export const OPERATIONAL_CARD_NOTIFICATION_KINDS = [
  "manual_payment_confirmed",
  "manual_payment_denied",
  "manual_payment_resolved_reported",
  "payment_received",
  "shift_end_reminder",
  "missed_shift_clarification",
  "admin_broadcast",
  "introductory_inquiry",
  "search_broadcast",
  "search_broadcast_response"
] as const satisfies readonly CanonicalNotificationKind[];

export const GLOBAL_OPERATIONAL_NOTIFICATION_KINDS = [
  ...COORDINATION_NOTIFICATION_KINDS,
  ...OPERATIONAL_CARD_NOTIFICATION_KINDS
] as const satisfies readonly CanonicalNotificationKind[];

export type CoordinationNotificationKind = (typeof COORDINATION_NOTIFICATION_KINDS)[number];
export type OperationalCardNotificationKind = (typeof OPERATIONAL_CARD_NOTIFICATION_KINDS)[number];
export type GlobalOperationalNotificationKind = (typeof GLOBAL_OPERATIONAL_NOTIFICATION_KINDS)[number];

export type CoordinationNotification = {
  id: string;
  kind: GlobalOperationalNotificationKind;
  title: string;
  body: string;
  payload: CanonicalNotificationPayload;
  created_at: string;
  read_at: string | null;
  /** Persisted notifications.dedupe_key. Completion rows end with ":paid". */
  dedupe_key: string | null;
};

/** Suffix written by the paid-completion notification. Historical confirm rows omit it. */
export const PAID_PAYMENT_COMPLETION_DEDUPE_SUFFIX = ":paid";

export function isPaidPaymentCompletionDedupeKey(value: unknown): boolean {
  return String(value ?? "").trim().endsWith(PAID_PAYMENT_COMPLETION_DEDUPE_SUFFIX);
}

export function isPaidPaymentCompletionNotification(args: {
  kind?: string | null;
  dedupeKey?: unknown;
}): boolean {
  return String(args.kind ?? "") === "manual_payment_confirmed" && isPaidPaymentCompletionDedupeKey(args.dedupeKey);
}

const COORDINATION_KIND_SET = new Set<string>(COORDINATION_NOTIFICATION_KINDS);
const GLOBAL_OPERATIONAL_KIND_SET = new Set<string>(GLOBAL_OPERATIONAL_NOTIFICATION_KINDS);

const COORDINATION_TITLE: Record<CoordinationNotificationKind, string> = {
  booking_request: "בקשת תיאום משמרת",
  booking_approved: "הבייביסיטר אישרה את המשמרת!",
  booking_rejected: "הבקשה נדחתה",
  booking_cancellation_requested: "התקבלה בקשת ביטול למשמרת",
  booking_cancellation_approved: "עודכן סטטוס ביטול המשמרת",
  pending_no_response_reminder: "הבייביסיטר עדיין לא הגיבה לבקשתך",
  booking_withdrawn_by_parent: "ההורה ביטל את בקשת המשמרת",
  pending_booking_expired: "הבקשה נסגרה",
  shift_confirmed: "המשמרת אושרה בהצלחה"
};

const OPERATIONAL_FALLBACK_TITLE: Record<OperationalCardNotificationKind, string> = {
  manual_payment_confirmed: "✅ הבייביסיטר אישרה את קבלת התשלום",
  manual_payment_denied: "התשלום לא אושר",
  manual_payment_resolved_reported: "ההורה דיווח שהתשלום הוסדר",
  payment_received: "תשלום התקבל",
  shift_end_reminder: "המשמרת מסתיימת בעוד 30 דקות",
  missed_shift_clarification: "המשמרת לא התקיימה",
  admin_broadcast: "הודעת מערכת",
  introductory_inquiry: "פניית היכרות",
  search_broadcast: "הורה באזור שלך מחפש בייביסיטר!",
  search_broadcast_response: "עדכון לפנייה מחיפוש"
};

export function isCoordinationNotificationKind(value: string): value is CoordinationNotificationKind {
  return COORDINATION_KIND_SET.has(value);
}

export function isOperationalCardNotificationKind(value: string): value is OperationalCardNotificationKind {
  return (OPERATIONAL_CARD_NOTIFICATION_KINDS as readonly string[]).includes(value);
}

export function isGlobalOperationalNotificationKind(
  value: string
): value is GlobalOperationalNotificationKind {
  return GLOBAL_OPERATIONAL_KIND_SET.has(value);
}

export function coordinationNotificationTitle(
  kind: CoordinationNotificationKind,
  fallbackTitle?: string | null
): string {
  return COORDINATION_TITLE[kind] || String(fallbackTitle ?? "").trim() || "עדכון תיאום משמרת";
}

const HEBREW_TEXT = /[\u0590-\u05FF]/;

export function introductoryInquiryNotificationTitle(
  storedTitle: string | null | undefined,
  payload?: CanonicalNotificationPayload | null
): string {
  const stored = String(storedTitle ?? "").trim();
  if (HEBREW_TEXT.test(stored)) return stored;
  if (String(payload?.message_id ?? "").trim()) return "הודעה חדשה בפניית היכרות";
  switch (String(payload?.status ?? "")) {
    case "cancelled":
      return "הפנייה בוטלה";
    case "acknowledged":
      return "אושר יצירת קשר";
    case "declined":
      return "הפנייה נדחתה";
    case "expired":
      return "הפנייה פגה";
    default:
      return "פניית היכרות";
  }
}

export function introductoryInquiryNotificationBody(
  storedBody: string | null | undefined,
  payload?: CanonicalNotificationPayload | null
): string {
  const stored = String(storedBody ?? "").trim();
  if (String(payload?.message_id ?? "").trim() || HEBREW_TEXT.test(stored)) return stored;
  switch (String(payload?.status ?? "")) {
    case "cancelled":
      return "ההורה ביטל את פניית ההיכרות.";
    case "acknowledged":
      return "הבייביסיטרית אישרה יצירת קשר.";
    case "declined":
      return "הבייביסיטרית דחתה את הפנייה.";
    case "expired":
      return "הפנייה לא נענתה ופגה אחרי 72 שעות.";
    default:
      return "התקבלה פניית היכרות חדשה.";
  }
}

export function isCancelledSearchBroadcastNotice(args: {
  kind?: string | null;
  dedupeKey?: unknown;
  payload?: { status?: unknown } | null;
}): boolean {
  if (String(args.kind ?? "") !== "search_broadcast") return false;
  return (
    String(args.dedupeKey ?? "").startsWith("cancel:") || String(args.payload?.status ?? "") === "cancelled"
  );
}

export function globalOperationalNotificationTitle(
  kind: GlobalOperationalNotificationKind,
  fallbackTitle?: string | null,
  payload?: CanonicalNotificationPayload | null,
  dedupeKey?: unknown
): string {
  if (kind === "search_broadcast") {
    return isCancelledSearchBroadcastNotice({ kind, payload, dedupeKey })
      ? SEARCH_BROADCAST_CANCELLED_TITLE
      : SEARCH_BROADCAST_INCOMING_TITLE;
  }
  if (kind === "search_broadcast_response" && String(payload?.decision ?? "") === "interested") {
    return SEARCH_BROADCAST_INTEREST_TITLE;
  }
  if (kind === "search_broadcast_response" && String(payload?.decision ?? "") === "declined") {
    return SEARCH_BROADCAST_DECLINED_TITLE;
  }
  if (kind === "introductory_inquiry") {
    return introductoryInquiryNotificationTitle(fallbackTitle, payload);
  }
  if (isCoordinationNotificationKind(kind)) {
    return coordinationNotificationTitle(kind, fallbackTitle);
  }
  const fromRow = String(fallbackTitle ?? "").trim();
  if (fromRow) return fromRow;
  if (isOperationalCardNotificationKind(kind)) return OPERATIONAL_FALLBACK_TITLE[kind];
  return "עדכון";
}

export function operationalCardActionLabel(
  kind: GlobalOperationalNotificationKind,
  payload?: CanonicalNotificationPayload,
  dedupeKey?: unknown
): string {
  if (kind === "admin_broadcast") {
    if (broadcastQuestionIdFromPayload(payload)) return "למענה";
    const label = String(payload?.cta_label ?? "").trim();
    return label || "לפרטים";
  }
  if (kind === "introductory_inquiry") return "פתיחת השיחה";
  if (kind === "search_broadcast") {
    return isCancelledSearchBroadcastNotice({ kind, payload, dedupeKey }) ? SEARCH_BROADCAST_DECLINED_ACTION : "ללוח";
  }
  if (kind === "search_broadcast_response" && String(payload?.decision ?? "") === "declined") {
    return SEARCH_BROADCAST_DECLINED_ACTION;
  }
  if (kind === "search_broadcast_response") return "להמשך תיאום";
  if (kind === "payment_received") return "לארנק";
  if (
    kind === "manual_payment_confirmed" ||
    kind === "manual_payment_denied" ||
    kind === "manual_payment_resolved_reported"
  ) {
    return "לפרטים";
  }
  return "למשמרת";
}

export function coordinationBookingHref(
  kind: GlobalOperationalNotificationKind,
  role: "parent" | "sitter",
  payload: CanonicalNotificationPayload
): string {
  return notificationHrefForKind(kind, role, payload);
}

export function coordinationChatHref(
  role: "parent" | "sitter",
  payload: CanonicalNotificationPayload
): string | null {
  const bookingId = String(payload.booking_id ?? "").trim();
  if (!bookingId) return null;
  return `/${role}/chat/${encodeURIComponent(bookingId)}`;
}

export function coordinationScheduleLabel(payload: CanonicalNotificationPayload): string | null {
  const bookingDate = String(payload.booking_date ?? "").trim();
  const startTime = String(payload.start_time ?? "").trim();
  const endTime = String(payload.end_time ?? "").trim();
  if (!bookingDate || !startTime || !endTime) return null;
  try {
    return formatBookingSchedule({
      booking_date: bookingDate,
      start_time: startTime,
      end_time: endTime
    });
  } catch {
    return null;
  }
}

export function mapCoordinationNotificationRow(row: Record<string, unknown>): CoordinationNotification | null {
  const id = String(row.id ?? "").trim();
  const kindRaw = String(row.kind ?? "").trim();
  if (!id || !isGlobalOperationalNotificationKind(kindRaw)) return null;
  const payload =
    row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
      ? (row.payload as CanonicalNotificationPayload)
      : {};
  const readAt = row.read_at == null || row.read_at === "" ? null : String(row.read_at);
  const dedupeKey = String(row.dedupe_key ?? "").trim();
  return {
    id,
    kind: kindRaw,
    title: globalOperationalNotificationTitle(
      kindRaw,
      row.title != null ? String(row.title) : null,
      payload,
      dedupeKey
    ),
    body:
      kindRaw === "search_broadcast"
        ? isCancelledSearchBroadcastNotice({ kind: kindRaw, dedupeKey, payload })
          ? SEARCH_BROADCAST_CANCELLED_BODY
          : SEARCH_BROADCAST_INCOMING_BODY
        : kindRaw === "search_broadcast_response" && String(payload.decision ?? "") === "interested"
          ? SEARCH_BROADCAST_INTEREST_BODY
        : kindRaw === "search_broadcast_response" && String(payload.decision ?? "") === "declined"
          ? SEARCH_BROADCAST_DECLINED_BODY
        : kindRaw === "introductory_inquiry"
          ? introductoryInquiryNotificationBody(row.body != null ? String(row.body) : null, payload)
          : String(row.body ?? "").trim(),
    payload,
    created_at: String(row.created_at ?? ""),
    read_at: readAt,
    dedupe_key: dedupeKey || null
  };
}

function sortNewestFirst(rows: CoordinationNotification[]): CoordinationNotification[] {
  return [...rows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id.localeCompare(a.id));
}

/** Idempotent merge by notification id. Read rows drop out; unread rows replace in place. */
export function mergeCoordinationNotifications(
  current: CoordinationNotification[],
  incoming: CoordinationNotification | CoordinationNotification[]
): CoordinationNotification[] {
  const next = new Map(current.map((row) => [row.id, row]));
  const rows = Array.isArray(incoming) ? incoming : [incoming];
  for (const row of rows) {
    if (row.read_at) {
      next.delete(row.id);
      continue;
    }
    next.set(row.id, row);
  }
  return sortNewestFirst([...next.values()]);
}

export function applyCoordinationRealtimeChange(
  current: CoordinationNotification[],
  payload: {
    eventType?: string;
    new?: Record<string, unknown> | null;
    old?: Record<string, unknown> | null;
  }
): CoordinationNotification[] {
  const event = String(payload.eventType ?? "").toUpperCase();
  if (event === "DELETE") {
    const id = String(payload.old?.id ?? payload.new?.id ?? "").trim();
    if (!id) return current;
    return current.filter((row) => row.id !== id);
  }

  const mapped = payload.new ? mapCoordinationNotificationRow(payload.new) : null;
  if (!mapped) return current;
  return mergeCoordinationNotifications(current, mapped);
}

export const OPERATIONAL_EVENT_POPUP_DURATION_MS = 8000;
export const MAX_LIVE_OPERATIONAL_EVENT_POPUPS = 2;

export function isAdminBroadcastNotificationKind(value: string | null | undefined): boolean {
  return String(value ?? "").trim() === "admin_broadcast";
}

/** Event-time popups only — never from historical unread rows or read_at. */
export function shouldPresentOperationalEventPopup(args: {
  eventType?: string;
  pathname: string | null;
  kind?: string | null;
  dedupeKey?: unknown;
  payload?: CanonicalNotificationPayload | null;
}): boolean {
  if (String(args.eventType ?? "").toUpperCase() !== "INSERT") return false;
  const kind = String(args.kind ?? "");
  if (isAdminBroadcastNotificationKind(kind)) return true;
  // Only the paid-completion row surfaces. Confirm-time rows share the kind and stay hidden.
  if (kind === "manual_payment_confirmed") {
    return isPaidPaymentCompletionDedupeKey(args.dedupeKey);
  }
  // An open introductory inquiry stays actionable on the sitter dashboard.
  if (isOpenIntroductoryInquiryNotification({ kind, payload: args.payload })) return true;
  // An open Search Broadcast stays actionable on the sitter dashboard. A cancel notice does not.
  if (
    isSearchBroadcastExemptFromOperationalCardSuppression({
      kind,
      dedupeKey: args.dedupeKey,
      payload: args.payload
    })
  ) {
    return true;
  }
  if (kind === "search_broadcast") return false;
  if (isOperationalCardsSuppressedRoute(args.pathname)) return false;
  return isGlobalOperationalNotificationKind(kind);
}

/** Broadcasts and open inquiry cards stay until the sitter acts. Other live cards use the short timer. */
export function shouldAutoDismissOperationalPopup(args: {
  kind?: string | null;
  payload?: CanonicalNotificationPayload | null;
}): boolean {
  if (isAdminBroadcastNotificationKind(args.kind)) return false;
  if (args.kind === "search_broadcast") return false;
  if (isOpenIntroductoryInquiryNotification(args)) return false;
  return true;
}

/** Keep every other kind, and at most the newest paid-completion card. */
export function collapsePaymentCompletionCards(
  rows: CoordinationNotification[]
): CoordinationNotification[] {
  let newest: CoordinationNotification | null = null;
  const others: CoordinationNotification[] = [];
  for (const row of rows) {
    if (row.kind !== "manual_payment_confirmed") {
      others.push(row);
      continue;
    }
    if (!isPaidPaymentCompletionDedupeKey(row.dedupe_key)) continue;
    if (
      !newest ||
      String(row.created_at).localeCompare(String(newest.created_at)) > 0 ||
      (String(row.created_at) === String(newest.created_at) && row.id.localeCompare(newest.id) > 0)
    ) {
      newest = row;
    }
  }
  return sortNewestFirst(newest ? [...others, newest] : others);
}

/**
 * Login and refresh replay. Historical confirm-time rows stay in the table and are not returned.
 * An empty result is correct while the paid-completion migration has not created any ":paid" rows.
 */
export function selectReplayablePaymentCompletionNotifications(
  rows: ReadonlyArray<Record<string, unknown>>
): CoordinationNotification[] {
  const completions = rows
    .filter((row) => row.read_at == null || row.read_at === "")
    .filter((row) =>
      isPaidPaymentCompletionNotification({
        kind: row.kind != null ? String(row.kind) : null,
        dedupeKey: row.dedupe_key
      })
    )
    .map((row) => mapCoordinationNotificationRow(row))
    .filter((row): row is CoordinationNotification => Boolean(row));
  return collapsePaymentCompletionCards(completions);
}

/** Close (X) persists read_at for this id. The auto-hide timer does not. */
export function shouldPersistOperationalCardRead(args: {
  markRead?: boolean;
  kind?: string | null;
  dedupeKey?: unknown;
}): boolean {
  if (!args.markRead) return false;
  if (isAdminBroadcastNotificationKind(args.kind)) return false;
  return isPaidPaymentCompletionNotification({ kind: args.kind, dedupeKey: args.dedupeKey });
}

export function applyOperationalEventPopupChange(
  current: CoordinationNotification[],
  payload: {
    eventType?: string;
    new?: Record<string, unknown> | null;
    old?: Record<string, unknown> | null;
  },
  pathname: string | null
): CoordinationNotification[] {
  const event = String(payload.eventType ?? "").toUpperCase();
  if (event === "DELETE") {
    const id = String(payload.old?.id ?? payload.new?.id ?? "").trim();
    if (!id) return current;
    return current.filter((row) => row.id !== id);
  }

  if (event !== "INSERT") return current;

  const record = payload.new;
  const kind = String(record?.kind ?? "");
  const dedupeKey = record?.dedupe_key;
  const notificationPayload = notificationPayloadFromRecord(record);
  if (
    !shouldPresentOperationalEventPopup({
      eventType: event,
      pathname,
      kind,
      dedupeKey,
      payload: notificationPayload
    })
  ) {
    return current;
  }

  const mapped = record ? mapCoordinationNotificationRow(record) : null;
  if (!mapped) return current;
  return capLiveOperationalEventPopups(collapsePaymentCompletionCards(mergeCoordinationNotifications(current, mapped)));
}

function notificationPayloadFromRecord(
  record: Record<string, unknown> | null | undefined
): CanonicalNotificationPayload | null {
  const payload = record?.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  return payload as CanonicalNotificationPayload;
}

const SEARCH_BROADCAST_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Broadcast id for an incoming Search Broadcast request. Cancel notices are not requests. */
export function searchBroadcastRequestKey(row: {
  kind?: string | null;
  dedupe_key?: string | null;
  payload?: { broadcast_id?: unknown; status?: unknown } | null;
}): string | null {
  if (
    !isSearchBroadcastExemptFromOperationalCardSuppression({
      kind: row.kind,
      dedupeKey: row.dedupe_key,
      payload: row.payload
    })
  ) {
    return null;
  }
  const fromPayload = String(row.payload?.broadcast_id ?? "").trim();
  if (SEARCH_BROADCAST_ID.test(fromPayload)) return fromPayload;
  const fromDedupe = String(row.dedupe_key ?? "").trim();
  return SEARCH_BROADCAST_ID.test(fromDedupe) ? fromDedupe : null;
}

function preferSearchBroadcastCard(
  candidate: CoordinationNotification,
  current: CoordinationNotification
): boolean {
  const candidateStored = !candidate.id.startsWith("actionable:");
  const currentStored = !current.id.startsWith("actionable:");
  if (candidateStored !== currentStored) return candidateStored;
  const created = String(candidate.created_at).localeCompare(String(current.created_at));
  if (created !== 0) return created > 0;
  return candidate.id.localeCompare(current.id) > 0;
}

/** One card per broadcast. A refresh of the same request does not add a second card. */
export function dedupeSearchBroadcastRequests(rows: CoordinationNotification[]): CoordinationNotification[] {
  const best = new Map<string, CoordinationNotification>();
  const rest: CoordinationNotification[] = [];
  for (const row of rows) {
    const key = searchBroadcastRequestKey(row);
    if (!key) {
      rest.push(row);
      continue;
    }
    const existing = best.get(key);
    if (!existing || preferSearchBroadcastCard(row, existing)) best.set(key, row);
  }
  return [...rest, ...best.values()];
}

export function mapActionableSearchBroadcastRow(row: Record<string, unknown>): CoordinationNotification | null {
  const broadcastId = String(row.broadcast_id ?? "").trim();
  if (!SEARCH_BROADCAST_ID.test(broadcastId)) return null;
  const notificationId = String(row.notification_id ?? "").trim();
  const text = (value: unknown) => (value == null || value === "" ? undefined : String(value));
  return {
    id: SEARCH_BROADCAST_ID.test(notificationId) ? notificationId : `actionable:${broadcastId}`,
    kind: "search_broadcast",
    title: SEARCH_BROADCAST_INCOMING_TITLE,
    body: SEARCH_BROADCAST_INCOMING_BODY,
    payload: {
      broadcast_id: broadcastId,
      city: text(row.city),
      booking_date: text(row.booking_date),
      start_time: text(row.start_time),
      end_time: text(row.end_time)
    },
    created_at: String(row.created_at ?? ""),
    read_at: null,
    dedupe_key: broadcastId
  };
}

/**
 * Replaces Search Broadcast cards with the authoritative open set.
 * Dismissed requests leave the popup and stay in `parked`.
 * Closed or missing requests are removed. Other notification kinds stay.
 */
export function mergeActionableSearchBroadcasts(args: {
  current: CoordinationNotification[];
  loaded: CoordinationNotification[];
  dismissedIds: ReadonlySet<string>;
  closedIds: ReadonlySet<string>;
}): { visible: CoordinationNotification[]; parked: CoordinationNotification[] } {
  const loadedByKey = new Map<string, CoordinationNotification>();
  for (const row of dedupeSearchBroadcastRequests(args.loaded)) {
    const key = searchBroadcastRequestKey(row);
    if (!key || args.closedIds.has(key)) continue;
    loadedByKey.set(key, row);
  }
  const visible: CoordinationNotification[] = [];
  for (const row of args.current) {
    if (searchBroadcastRequestKey(row)) continue;
    visible.push(row);
  }
  const parked: CoordinationNotification[] = [];
  for (const [key, row] of loadedByKey) {
    if (args.dismissedIds.has(key)) parked.push(row);
    else visible.push(row);
  }
  return {
    visible: sortNewestFirst(collapsePaymentCompletionCards(visible)),
    parked: sortNewestFirst(parked)
  };
}

export async function fetchActionableSearchBroadcasts(
  supabase: SupabaseClient,
  userId: string
): Promise<{ notifications: CoordinationNotification[]; error: string | null }> {
  const uid = userId.trim();
  if (!uid) return { notifications: [], error: null };

  const { data, error } = await supabase.rpc("list_my_actionable_search_broadcasts");
  if (error) {
    return { notifications: [], error: readSupabaseErrorMessage(error) };
  }
  const rows = Array.isArray(data) ? data : [];
  const notifications = rows
    .map((row) =>
      row && typeof row === "object" ? mapActionableSearchBroadcastRow(row as Record<string, unknown>) : null
    )
    .filter((row): row is CoordinationNotification => Boolean(row));
  return { notifications: sortNewestFirst(dedupeSearchBroadcastRequests(notifications)), error: null };
}

/** Open inquiry and Search Broadcast cards are not limited by the short-lived popup cap. */
export function capLiveOperationalEventPopups(rows: CoordinationNotification[]): CoordinationNotification[] {
  const inquiries: CoordinationNotification[] = [];
  const broadcasts: CoordinationNotification[] = [];
  const others: CoordinationNotification[] = [];
  for (const row of rows) {
    if (isOpenIntroductoryInquiryNotification(row)) inquiries.push(row);
    else if (searchBroadcastRequestKey(row)) broadcasts.push(row);
    else others.push(row);
  }
  const openIds = new Set(inquiries.map((row) => introductoryInquiryId(row)).filter((id) => id.length > 0));
  const dedupedInquiries = selectActionableIntroductoryInquiryNotifications(inquiries, openIds);
  return sortNewestFirst([
    ...dedupedInquiries,
    ...dedupeSearchBroadcastRequests(broadcasts),
    ...others.slice(0, MAX_LIVE_OPERATIONAL_EVENT_POPUPS)
  ]);
}

export async function fetchUnreadCoordinationNotifications(
  supabase: SupabaseClient,
  userId: string
): Promise<{ notifications: CoordinationNotification[]; error: string | null }> {
  const uid = userId.trim();
  if (!uid) return { notifications: [], error: null };

  const { data, error } = await supabase
    .from(NOTIFICATIONS_TABLE)
    .select("id, kind, title, body, payload, created_at, read_at")
    .eq("user_id", uid)
    .in("kind", [...GLOBAL_OPERATIONAL_NOTIFICATION_KINDS])
    .is("read_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    return { notifications: [], error: readSupabaseErrorMessage(error) };
  }

  const notifications = ((data ?? []) as Record<string, unknown>[])
    .map((row) => mapCoordinationNotificationRow(row))
    .filter((row): row is CoordinationNotification => Boolean(row));

  return { notifications: sortNewestFirst(notifications), error: null };
}

export async function fetchUnreadPaymentCompletionNotifications(
  supabase: SupabaseClient,
  userId: string
): Promise<{ notifications: CoordinationNotification[]; error: string | null }> {
  const uid = userId.trim();
  if (!uid) return { notifications: [], error: null };

  const { data, error } = await supabase
    .from(NOTIFICATIONS_TABLE)
    .select("id, kind, title, body, payload, created_at, read_at, dedupe_key")
    .eq("user_id", uid)
    .eq("kind", "manual_payment_confirmed")
    .like("dedupe_key", `%${PAID_PAYMENT_COMPLETION_DEDUPE_SUFFIX}`)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) {
    return { notifications: [], error: readSupabaseErrorMessage(error) };
  }

  return {
    notifications: selectReplayablePaymentCompletionNotifications((data ?? []) as Record<string, unknown>[]),
    error: null
  };
}

/**
 * Unread ordinary admin broadcasts. Interactive questions are excluded here so
 * they cannot take these replay slots. The dashboard question card and the
 * unanswered badge read the signed-in user's recipient rows instead.
 * A failed answer lookup is reported and is not treated as "already answered".
 */
export async function fetchUnreadAdminBroadcastNotifications(
  supabase: SupabaseClient,
  userId: string
): Promise<{ notifications: CoordinationNotification[]; error: string | null; questionStatusError: string | null }> {
  const uid = userId.trim();
  if (!uid) return { notifications: [], error: null, questionStatusError: null };

  const { data, error } = await supabase
    .from(NOTIFICATIONS_TABLE)
    .select("id, kind, title, body, payload, created_at, read_at")
    .eq("user_id", uid)
    .eq("kind", "admin_broadcast")
    .is("read_at", null)
    .filter("payload->>question_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(ORDINARY_BROADCAST_CARD_LIMIT);

  if (error) {
    return { notifications: [], error: readSupabaseErrorMessage(error), questionStatusError: null };
  }

  const notifications = sortNewestFirst(
    ((data ?? []) as Record<string, unknown>[])
      .map((row) => mapCoordinationNotificationRow(row))
      .filter((row): row is CoordinationNotification => Boolean(row))
  );
  const includesQuestion = notifications.some((row) => broadcastQuestionIdFromPayload(row.payload));
  const answered = includesQuestion
    ? await fetchAnsweredBroadcastQuestionIds(supabase)
    : { ids: new Set<string>(), error: null };
  const withoutAnswered = answered.error
    ? notifications.filter((row) => !broadcastQuestionIdFromPayload(row.payload))
    : omitAnsweredBroadcastQuestions(notifications, answered.ids);

  return {
    notifications: ordinaryAdminBroadcastsForReplay(withoutAnswered),
    error: null,
    questionStatusError: answered.error ? "לא הצלחנו לבדוק אם השאלה כבר נענתה." : null
  };
}

/**
 * Unread sitter inquiry notifications whose inquiry is still open.
 * A failed inquiry read returns an error so callers keep the cards they already show.
 */
export async function fetchUnreadOpenIntroductoryInquiryNotifications(
  supabase: SupabaseClient,
  userId: string
): Promise<{ notifications: CoordinationNotification[]; error: string | null }> {
  const uid = userId.trim();
  if (!uid) return { notifications: [], error: null };

  const [notificationResult, inquiryResult] = await Promise.all([
    supabase
      .from(NOTIFICATIONS_TABLE)
      .select("id, kind, title, body, payload, created_at, read_at, dedupe_key")
      .eq("user_id", uid)
      .eq("kind", "introductory_inquiry")
      .is("read_at", null)
      .order("created_at", { ascending: false }),
    supabase.rpc("list_my_inquiries")
  ]);

  if (notificationResult.error) {
    return { notifications: [], error: readSupabaseErrorMessage(notificationResult.error) };
  }
  if (inquiryResult.error || !Array.isArray(inquiryResult.data)) {
    return {
      notifications: [],
      error: inquiryResult.error
        ? readSupabaseErrorMessage(inquiryResult.error)
        : "לא ניתן לבדוק אילו פניות עדיין פתוחות."
    };
  }

  const mapped = ((notificationResult.data ?? []) as Record<string, unknown>[])
    .map((row) => mapCoordinationNotificationRow(row))
    .filter((row): row is CoordinationNotification => Boolean(row));

  return {
    notifications: selectActionableIntroductoryInquiryNotifications(
      mapped,
      openIntroductoryInquiryIdsForSitter(inquiryResult.data, uid)
    ),
    error: null
  };
}
