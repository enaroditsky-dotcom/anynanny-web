import { parentIdentityVerificationHref } from "@/lib/trust/request-recipient-filters";

/** Successful search broadcasts allowed for one parent on one Asia/Jerusalem day. */
export const SEARCH_BROADCAST_DAILY_LIMIT = 3;

export const SEARCH_BROADCAST_PHONE_GRANT_MS = 72 * 60 * 60 * 1000;

export const SEARCH_BROADCAST_RESULTS_ANCHOR = "parent-search-sitter-results";

export const SEARCH_BROADCAST_VERIFICATION_TITLE = "אימות זהות פותח יותר אפשרויות";

export const SEARCH_BROADCAST_VERIFICATION_FOLLOWUP =
  "באמצעות אימות הזהות שלך ניתן להגדיל את הסיכוי למצוא בייביסיטרית מתאימה.";

export const SEARCH_BROADCAST_VERIFY_CTA = "לאימות הזהות שלי";

export const SEARCH_BROADCAST_BACK_CTA = "חזרה לתוצאות החיפוש";

const IDEMPOTENCY_KEY = /^[A-Za-z0-9:_-]{1,80}$/;

const SEARCH_RESULTS_PATH = "/parent/search/results";

/** Query keys written by parentSearchFiltersToUrlSearchParams. Anything else is rejected. */
const SEARCH_RESULTS_QUERY_KEYS = new Set([
  "roleType",
  "serviceType",
  "serial",
  "city",
  "date",
  "endDate",
  "startTime",
  "endTime",
  "minYearsExperience",
  "minRating",
  "maxHourlyRate",
  "verifiedOnly",
  "favoritesOnly"
]);

export function searchBroadcastVerificationBody(count: number): string {
  return `${count} בייביסיטריות נוספות שעונות לתנאי החיפוש שלך בחרו לקבל פניות רק מהורים בעלי זהות מאומתת.`;
}

export function isSearchBroadcastIdempotencyKey(value: string | null | undefined): boolean {
  return IDEMPOTENCY_KEY.test(String(value ?? "").trim());
}

/**
 * Earlier of the requested shift start and 72 hours after the broadcast was created.
 * The database stores this instant and contact_phone_access_state compares it to now().
 */
export function searchBroadcastPhoneExpiresAt(shiftStart: Date, createdAt: Date): Date {
  const cap = new Date(createdAt.getTime() + SEARCH_BROADCAST_PHONE_GRANT_MS);
  return shiftStart.getTime() <= cap.getTime() ? new Date(shiftStart.getTime()) : cap;
}

export function searchBroadcastPhoneGrantActive(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() > now.getTime();
}

/**
 * The send confirmation mentions visible numbers only after contact-phone
 * reveal returned at least one. Immediate disclosure off, test for a
 * non-participant, expiry, and a finished-shift denial all reveal nothing
 * from the broadcast itself, so the second sentence stays off.
 */
export function searchBroadcastSentMessage(recipientCount: number, revealedPhoneCount: number): string {
  const sent = `הפנייה נשלחה ל-${recipientCount} בייביסיטריות.`;
  if (revealedPhoneCount > 0) return `${sent} מספרי הטלפון הזמינים מוצגים בכרטיסים.`;
  return sent;
}

export type BroadcastSubmissionDecision =
  | "replay"
  | "verification_required"
  | "no_recipients"
  | "daily_limit"
  | "insert";

/**
 * Decision order enforced inside submit_search_broadcast after the parent lock is held.
 * Replay does not insert, notify, grant a phone, or consume another daily slot.
 */
export function broadcastSubmissionDecision(input: {
  idempotentReplay: boolean;
  recipientCount: number;
  excludedVerifiedParentCount: number;
  successfulBroadcastsToday: number;
}): BroadcastSubmissionDecision {
  if (input.idempotentReplay) return "replay";
  if (input.recipientCount === 0 && input.excludedVerifiedParentCount > 0) return "verification_required";
  if (input.recipientCount <= 0) return "no_recipients";
  if (input.successfulBroadcastsToday >= SEARCH_BROADCAST_DAILY_LIMIT) return "daily_limit";
  return "insert";
}

/** Same-origin search results URL, or null. Does not accept an external origin. */
export function searchBroadcastReturnPath(value: string | null | undefined): string | null {
  const raw = String(value ?? "").trim();
  if (!raw.startsWith(SEARCH_RESULTS_PATH) || raw.length > 2000) return null;
  if (raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, "https://anynanny.local");
  } catch {
    return null;
  }
  if (url.pathname !== SEARCH_RESULTS_PATH) return null;
  const params = new URLSearchParams();
  for (const [key, param] of url.searchParams.entries()) {
    if (!SEARCH_RESULTS_QUERY_KEYS.has(key)) return null;
    params.append(key, param);
  }
  const query = params.toString();
  return query ? `${SEARCH_RESULTS_PATH}?${query}` : SEARCH_RESULTS_PATH;
}

/** Existing Didit entry, plus the current results URL when it is safe to return there. */
export function searchBroadcastVerificationHref(returnPath: string | null | undefined): string {
  const base = parentIdentityVerificationHref();
  const safe = searchBroadcastReturnPath(returnPath);
  if (!safe) return base;
  const params = new URLSearchParams(base.split("?")[1] ?? "");
  params.set("next", safe);
  return `/parent/profile?${params.toString()}`;
}
