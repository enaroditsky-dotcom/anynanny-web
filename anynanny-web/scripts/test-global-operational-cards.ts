import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyOperationalEventPopupChange,
  mapCoordinationNotificationRow,
  operationalCardActionLabel,
  capLiveOperationalEventPopups,
  GLOBAL_OPERATIONAL_NOTIFICATION_KINDS,
  mapActionableSearchBroadcastRow,
  mergeActionableSearchBroadcasts,
  OPERATIONAL_CARD_NOTIFICATION_KINDS,
  OPERATIONAL_EVENT_POPUP_DURATION_MS,
  isGlobalOperationalNotificationKind,
  shouldAutoDismissOperationalPopup,
  shouldPresentOperationalEventPopup,
  type CoordinationNotification
} from "../lib/notifications/coordination";
import {
  parseOperationalCardIdSet,
  serializeOperationalCardIdSet,
  withOperationalCardId,
  withoutOperationalCardId
} from "../lib/notifications/operational-card-session";
import { isOperationalCardsSuppressedRoute } from "../lib/notifications/operational-card-routes";
import {
  MAX_COLLAPSED_OPERATIONAL_CARDS,
  MAX_EXPANDED_OPERATIONAL_CARDS,
  minimizedIdsAfterExpand,
  partitionOperationalCards
} from "../lib/notifications/operational-card-stack";
import { DEFERRED_NOTIFICATION_KINDS, notificationHrefForKind } from "../lib/notifications/kinds";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

assert.deepEqual(
  [...OPERATIONAL_CARD_NOTIFICATION_KINDS],
  [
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
  ]
);
assert.equal(isGlobalOperationalNotificationKind("payment_required"), false);
assert.equal(isGlobalOperationalNotificationKind("manual_payment_reported"), false);

for (const kind of OPERATIONAL_CARD_NOTIFICATION_KINDS) {
  assert.equal(isGlobalOperationalNotificationKind(kind), true);
}
assert.equal((GLOBAL_OPERATIONAL_NOTIFICATION_KINDS as readonly string[]).includes("chat_message"), false);
assert.equal((GLOBAL_OPERATIONAL_NOTIFICATION_KINDS as readonly string[]).includes("broadcast_alert"), false);
for (const kind of DEFERRED_NOTIFICATION_KINDS) {
  assert.equal(isGlobalOperationalNotificationKind(kind), false);
}

assert.equal(notificationHrefForKind("manual_payment_confirmed", "parent", {}), "/parent/dashboard");
assert.equal(notificationHrefForKind("manual_payment_reported", "sitter", {}), "/sitter/dashboard");
assert.equal(notificationHrefForKind("payment_required", "parent", {}), "/parent/dashboard");
assert.equal(notificationHrefForKind("payment_received", "sitter", {}), "/sitter/wallet");
assert.equal(notificationHrefForKind("missed_shift_clarification", "parent", {}), "/parent/dashboard");
assert.equal(notificationHrefForKind("shift_end_reminder", "sitter", {}), "/sitter/dashboard");
assert.equal(operationalCardActionLabel("booking_approved"), "למשמרת");

assert.equal(isOperationalCardsSuppressedRoute("/parent/dashboard"), true);
assert.equal(isOperationalCardsSuppressedRoute("/sitter/dashboard"), true);
assert.equal(isOperationalCardsSuppressedRoute("/parent/dashboard/"), true);
assert.equal(isOperationalCardsSuppressedRoute("/sitter/dashboard?tab=pay"), true);
assert.equal(isOperationalCardsSuppressedRoute("/parent/profile"), false);
assert.equal(isOperationalCardsSuppressedRoute("/sitter/profile"), false);
assert.equal(isOperationalCardsSuppressedRoute("/parent/calendar"), false);
assert.equal(isOperationalCardsSuppressedRoute("/parent/dashboard/extra"), false);
assert.equal(isOperationalCardsSuppressedRoute("/sitter/shifts"), false);

const items = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `n${n}` }));
const stacked = partitionOperationalCards(items, new Set(), new Set());
assert.equal(MAX_EXPANDED_OPERATIONAL_CARDS, 2);
assert.equal(MAX_COLLAPSED_OPERATIONAL_CARDS, 3);
assert.deepEqual(
  stacked.expanded.map((row) => row.id),
  ["n1", "n2"]
);
assert.deepEqual(
  stacked.collapsed.map((row) => row.id),
  ["n3", "n4", "n5"]
);
assert.equal(stacked.overflowCount, 1);

const hidden = partitionOperationalCards(items, new Set(["n1"]), new Set(["n3"]));
assert.deepEqual(
  hidden.expanded.map((row) => row.id),
  ["n2", "n4"]
);

const afterExpand = minimizedIdsAfterExpand(items, new Set(), new Set(), "n3");
assert.equal(afterExpand.has("n2"), true);
assert.equal(afterExpand.has("n3"), false);
const expandedAfter = partitionOperationalCards(items, new Set(), afterExpand);
assert.deepEqual(
  expandedAfter.expanded.map((row) => row.id),
  ["n1", "n3"]
);

const parsed = parseOperationalCardIdSet(serializeOperationalCardIdSet(withOperationalCardId(new Set(), "abc")));
assert.equal(parsed.has("abc"), true);
assert.equal(withoutOperationalCardId(parsed, "abc").has("abc"), false);
assert.equal(parseOperationalCardIdSet("not-json").size, 0);

const session = read("lib/notifications/operational-card-session.ts");
assert.match(session, /sessionStorage/);
assert.doesNotMatch(session, /localStorage/);
assert.doesNotMatch(session, /read_at|dismissed_at/);

const ui = read("components/notifications/global-coordination-notifications.tsx");
assert.match(ui, /isOperationalCardsSuppressedRoute/);
assert.match(ui, /visibleItems/);
assert.match(ui, /fetchUnreadAdminBroadcastNotifications/);
assert.match(ui, /fetchUnreadPaymentCompletionNotifications/);
assert.match(ui, /fetchUnreadOpenIntroductoryInquiryNotifications/);
assert.match(ui, /mergeSitterIntroductoryInquiryNotifications/);
assert.match(ui, /shouldAutoDismissOperationalPopup/);
assert.match(ui, /INQUIRY_VIEWED_EVENT/);
assert.doesNotMatch(ui, /\/sitter\/inquiries/);
assert.match(ui, /kind: "introductory_inquiry"/);
assert.doesNotMatch(ui, /isOperationalCardsSuppressedRoute\(pathname\)\) return null/);
assert.doesNotMatch(ui, /fetchUnreadCoordinationNotifications/);
assert.doesNotMatch(ui, /event: "\*"/);
assert.match(ui, /event: "INSERT"/);
assert.match(ui, /pathnameRef/);
assert.match(ui, /applyOperationalEventPopupChange/);
assert.match(ui, /OPERATIONAL_EVENT_POPUP_DURATION_MS/);
assert.match(ui, /dismissPopup/);
assert.match(ui, /openHref/);
assert.match(ui, /markNotificationsReadBestEffort/);
assert.doesNotMatch(ui, /minimizeForSession|hideForSession|writeOperationalCardHiddenIds|writeOperationalCardMinimizedIds/);
assert.doesNotMatch(ui, /עוד \{stack\.overflowCount\} התראות/);
assert.match(ui, /z-\[60\]/);
assert.doesNotMatch(ui, /z-\[9999\]/);
assert.doesNotMatch(ui, /fixed inset-0/);
assert.doesNotMatch(ui, /subscribeToIncomingMessages/);
assert.match(ui, /filter: `user_id=eq\.\$\{userId\}`/);
assert.doesNotMatch(ui, /\[userId, isLoading, reload\]/);
assert.doesNotMatch(ui, /if \(suppressCards\)[\s\S]{0,80}markNotificationsRead/);

assert.equal(OPERATIONAL_EVENT_POPUP_DURATION_MS, 8000);
assert.equal(shouldAutoDismissOperationalPopup({ kind: "booking_approved" }), true);
assert.equal(
  shouldAutoDismissOperationalPopup({ kind: "manual_payment_confirmed", payload: { status: "paid" } }),
  true
);
assert.equal(shouldAutoDismissOperationalPopup({ kind: "admin_broadcast" }), false);
assert.equal(
  shouldAutoDismissOperationalPopup({
    kind: "introductory_inquiry",
    payload: { status: "open", inquiry_id: "inq-1" }
  }),
  false
);
assert.equal(
  shouldAutoDismissOperationalPopup({
    kind: "introductory_inquiry",
    payload: { status: "acknowledged", inquiry_id: "inq-1" }
  }),
  true
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/sitter/dashboard",
    kind: "introductory_inquiry",
    dedupeKey: "inq-1",
    payload: { status: "open", inquiry_id: "inq-1" }
  }),
  true
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/sitter/dashboard",
    kind: "booking_request"
  }),
  false
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/sitter/dashboard",
    kind: "search_broadcast",
    dedupeKey: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    payload: { broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }
  }),
  true
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/sitter/profile",
    kind: "search_broadcast",
    dedupeKey: "cancel:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    payload: { broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", status: "cancelled" }
  }),
  false
);
assert.equal(
  applyOperationalEventPopupChange(
    [],
    {
      eventType: "INSERT",
      new: {
        id: "live-inquiry",
        kind: "introductory_inquiry",
        title: "פניית היכרות",
        body: "התקבלה פניית היכרות חדשה.",
        payload: { inquiry_id: "inq-1", status: "open", sitter_id: "sitter-1" },
        dedupe_key: "inq-1",
        created_at: "2026-12-06T10:00:00.000Z",
        read_at: null
      }
    },
    "/sitter/dashboard"
  ).length,
  1
);
const inquiryBesideBooking = applyOperationalEventPopupChange(
  [
    {
      id: "n-approved",
      kind: "booking_approved",
      title: "הבייביסיטר אישרה את המשמרת!",
      body: "",
      payload: { booking_id: "b1" },
      created_at: "2026-12-06T09:00:00.000Z",
      read_at: null,
      dedupe_key: "b1"
    }
  ],
  {
    eventType: "INSERT",
    new: {
      id: "live-inquiry",
      kind: "introductory_inquiry",
      title: "פניית היכרות",
      body: "התקבלה פניית היכרות חדשה.",
      payload: { inquiry_id: "inq-1", status: "open", sitter_id: "sitter-1" },
      dedupe_key: "inq-1",
      created_at: "2026-12-06T10:00:00.000Z",
      read_at: null
    }
  },
  "/sitter/profile"
);
assert.equal(inquiryBesideBooking.filter((row) => row.kind === "introductory_inquiry").length, 1);
assert.equal(inquiryBesideBooking.some((row) => row.kind === "booking_approved"), true);
const duplicateInquiry = applyOperationalEventPopupChange(
  inquiryBesideBooking,
  {
    eventType: "INSERT",
    new: {
      id: "live-inquiry-2",
      kind: "introductory_inquiry",
      title: "פניית היכרות",
      body: "התקבלה פניית היכרות חדשה.",
      payload: { inquiry_id: "inq-1", status: "open", sitter_id: "sitter-1" },
      dedupe_key: "inq-1",
      created_at: "2026-12-06T10:05:00.000Z",
      read_at: null
    }
  },
  "/sitter/profile"
);
assert.equal(duplicateInquiry.filter((row) => row.kind === "introductory_inquiry").length, 1);
assert.equal(duplicateInquiry.find((row) => row.kind === "introductory_inquiry")?.id, "live-inquiry-2");
assert.equal(duplicateInquiry.some((row) => row.kind === "booking_approved"), true);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/parent/profile",
    kind: "manual_payment_confirmed",
    dedupeKey: "b1:paid"
  }),
  true
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/parent/dashboard",
    kind: "manual_payment_confirmed",
    dedupeKey: "b1:paid"
  }),
  true
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/parent/dashboard",
    kind: "manual_payment_confirmed",
    dedupeKey: "b1"
  }),
  false
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "INSERT",
    pathname: "/parent/dashboard",
    kind: "admin_broadcast"
  }),
  true
);
assert.equal(
  shouldPresentOperationalEventPopup({
    eventType: "UPDATE",
    pathname: "/parent/profile",
    kind: "manual_payment_confirmed"
  }),
  false
);
assert.equal(
  applyOperationalEventPopupChange(
    [],
    {
      eventType: "INSERT",
      new: {
        id: "old-unread",
        kind: "manual_payment_confirmed",
        title: "קבלת התשלום אושרה",
        body: "",
        payload: { status: "awaiting_sitter_rating" },
        dedupe_key: "booking-historical",
        created_at: "2026-09-01T10:00:00.000Z",
        read_at: null
      }
    },
    "/parent/dashboard"
  ).length,
  0
);
assert.equal(
  applyOperationalEventPopupChange(
    [],
    {
      eventType: "INSERT",
      new: {
        id: "live-pay",
        kind: "manual_payment_confirmed",
        title: "✅ הבייביסיטר אישרה את קבלת התשלום",
        body: "",
        payload: { status: "paid" },
        dedupe_key: "b1:paid",
        created_at: "2026-09-01T10:00:00.000Z",
        read_at: null
      }
    },
    "/parent/profile"
  ).length,
  1
);

const toast = read("components/notifications/global-chat-toast.tsx");
assert.match(toast, /z-\[70\]/);
assert.match(toast, /4\.75rem\+var\(--anynanny-now-dock/);
assert.match(toast, /CHAT_COMPOSER_ACTIVE_EVENT/);
assert.doesNotMatch(toast, /isOperationalCardsSuppressedRoute|\/parent\/dashboard/);

const provider = read("features/chat/incoming-chat-inbox-provider.tsx");
assert.equal(count(provider, "subscribeToIncomingMessages"), 1);

const shell = read("components/app-shell-gate.tsx");
assert.match(shell, /GlobalCoordinationNotifications/);
assert.match(shell, /IncomingChatInboxProvider/);

const broadcastHost = read("app/sitter/layout.tsx");
assert.match(broadcastHost, /SitterBroadcastAlertHost/);

const coordination = read("lib/notifications/coordination.ts");
assert.match(coordination, /GLOBAL_OPERATIONAL_NOTIFICATION_KINDS/);
assert.doesNotMatch(coordination, /confirm_start_required|confirm_end_required|rating_required/);
assert.match(coordination, /"manual_payment_confirmed"/);
assert.doesNotMatch(
  coordination.slice(coordination.indexOf("export const OPERATIONAL_CARD_NOTIFICATION_KINDS"), coordination.indexOf("export const GLOBAL_OPERATIONAL_NOTIFICATION_KINDS")),
  /payment_required|manual_payment_reported/
);

assert.doesNotMatch(ui, /ממתין לדירוג|awaiting_sitter_rating|payment_required|manual_payment_reported/);

function searchCard(id: string, broadcastId: string, createdAt: string): CoordinationNotification {
  return {
    id,
    kind: "search_broadcast",
    title: "הורה באזור שלך מחפש בייביסיטר!",
    body: "",
    payload: { broadcast_id: broadcastId, city: "חיפה", booking_date: "2026-12-20", start_time: "18:00", end_time: "22:00" },
    created_at: createdAt,
    read_at: null,
    dedupe_key: broadcastId
  };
}

const threeBroadcasts = capLiveOperationalEventPopups([
  searchCard("n1", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "2026-12-15T10:00:00.000Z"),
  searchCard("n2", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "2026-12-15T11:00:00.000Z"),
  searchCard("n3", "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "2026-12-15T12:00:00.000Z"),
  {
    id: "book-1",
    kind: "booking_approved",
    title: "הבייביסיטר אישרה את המשמרת!",
    body: "",
    payload: { booking_id: "b1" },
    created_at: "2026-12-15T09:00:00.000Z",
    read_at: null,
    dedupe_key: "b1"
  },
  {
    id: "book-2",
    kind: "booking_rejected",
    title: "עודכן סטטוס בקשת המשמרת",
    body: "",
    payload: { booking_id: "b2" },
    created_at: "2026-12-15T09:01:00.000Z",
    read_at: null,
    dedupe_key: "b2"
  },
  {
    id: "book-3",
    kind: "shift_confirmed",
    title: "המשמרת אושרה בהצלחה",
    body: "",
    payload: { booking_id: "b3" },
    created_at: "2026-12-15T09:02:00.000Z",
    read_at: null,
    dedupe_key: "b3"
  }
]);
assert.equal(threeBroadcasts.filter((row) => row.kind === "search_broadcast").length, 3);
assert.equal(threeBroadcasts.filter((row) => row.kind !== "search_broadcast").length, 2);

const readStillActionable = mapActionableSearchBroadcastRow({
  broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  notification_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  city: "חיפה",
  booking_date: "2026-12-20",
  start_time: "18:00",
  end_time: "22:00",
  created_at: "2026-12-15T10:00:00.000Z"
});
assert.equal(readStillActionable?.read_at, null);
assert.equal(readStillActionable?.id, "dddddddd-dddd-4ddd-8ddd-dddddddddddd");
const refreshed = mergeActionableSearchBroadcasts({
  current: [searchCard("actionable:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "2026-12-15T10:00:00.000Z")],
  loaded: readStillActionable ? [readStillActionable] : [],
  dismissedIds: new Set(),
  closedIds: new Set()
});
assert.equal(refreshed.visible.length, 1);
assert.equal(refreshed.visible[0]?.id, "dddddddd-dddd-4ddd-8ddd-dddddddddddd");
const dismissed = mergeActionableSearchBroadcasts({
  current: [],
  loaded: readStillActionable ? [readStillActionable] : [],
  dismissedIds: new Set(["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]),
  closedIds: new Set()
});
assert.equal(dismissed.visible.length, 0);
assert.equal(dismissed.parked.length, 1);
const answered = mergeActionableSearchBroadcasts({
  current: [searchCard("n1", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "2026-12-15T10:00:00.000Z")],
  loaded: [],
  dismissedIds: new Set(),
  closedIds: new Set()
});
assert.equal(answered.visible.length, 0);

const dashboardInsert = applyOperationalEventPopupChange(
  [],
  {
    eventType: "INSERT",
    new: {
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      kind: "search_broadcast",
      title: "הורה באזור שלך מחפש בייביסיטר!",
      body: "",
      payload: { broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
      dedupe_key: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      created_at: "2026-12-15T10:00:00.000Z",
      read_at: null
    }
  },
  "/sitter/dashboard"
);
assert.equal(dashboardInsert.length, 1);
assert.equal(dashboardInsert[0]?.kind, "search_broadcast");

const garbledDecline = mapCoordinationNotificationRow({
  id: "decline-1",
  kind: "search_broadcast_response",
  title: "????",
  body: "????",
  payload: { decision: "declined", broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  created_at: "2026-12-15T12:00:00.000Z",
  read_at: null,
  dedupe_key: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:sitter"
});
assert.equal(garbledDecline?.title, "עדכון לגבי הפנייה שלך");
assert.equal(garbledDecline?.body, "הבייביסיטרית ציינה שהפנייה אינה רלוונטית עבורה.");
assert.ok([...String(garbledDecline?.title)].some((char) => char >= "א" && char <= "ת"));
assert.equal(
  operationalCardActionLabel("search_broadcast_response", { decision: "declined" }),
  "סגירה"
);
assert.equal(
  operationalCardActionLabel("search_broadcast_response", { decision: "interested" }),
  "להמשך תיאום"
);
const garbledInterest = mapCoordinationNotificationRow({
  id: "interest-1",
  kind: "search_broadcast_response",
  title: "????",
  body: "????",
  payload: {
    decision: "interested",
    broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sitter_id: "22222222-2222-4222-8222-222222222222"
  },
  created_at: "2026-12-15T12:00:00.000Z",
  read_at: null
});
assert.equal(garbledInterest?.title, "יש בייביסיטרית שמעוניינת!");
assert.doesNotMatch(String(garbledInterest?.body), /להמשך תיאום|שליחת פנייה/);

console.log("global operational notification cards ok");
