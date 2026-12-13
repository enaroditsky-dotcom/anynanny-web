import type { SupabaseClient } from "@supabase/supabase-js";
import {
  normalizeParentSearchFilters,
  toListPublicSittersSearchRpcArgs,
  type ParentSearchFilters
} from "@/lib/sitter/parent-search-filters";
import { validateParentSearchCriteria } from "@/lib/sitter/parent-search-validation";
import {
  isSearchBroadcastIdempotencyKey,
  SEARCH_BROADCAST_DAILY_LIMIT
} from "@/lib/broadcast/search-broadcast-rules";

export const SEARCH_BROADCAST_PREVIEW_RPC = "preview_search_broadcast";
export const SEARCH_BROADCAST_SUBMIT_RPC = "submit_search_broadcast";

export const SEARCH_BROADCAST_TITLE = "שלח לכולם";
export const SEARCH_BROADCAST_DESCRIPTION =
  "באפשרותך לפנות לכל הבייביסיטריות שעונות לתנאי החיפוש שהזנת.";
export const SEARCH_BROADCAST_HELP =
  "זוהי פנייה שנשלחת במקביל לבייביסיטריות שעונות לתנאי החיפוש שהזנת. לאחר שליחת הפנייה, מספרי הטלפון הזמינים של הנמענות ייחשפו בהתאם להרשאות החשיפה.";

export const SEARCH_BROADCAST_INTERESTED_LABEL = "אני פנויה, הציגו אותי להורה!";
export const SEARCH_BROADCAST_DECLINE_LABEL = "לא רלוונטי עבורי";
export const SEARCH_BROADCAST_RESPOND_RPC = "respond_search_broadcast";
export const SEARCH_BROADCAST_CANCEL_RPC = "cancel_search_broadcast";

export function searchBroadcastButtonLabel(count: number): string {
  return `שלח ל-${count} בייביסיטריות`;
}

export type SearchBroadcastRpcArgs = {
  p_search_nanny_id: string | null;
  p_start_time: string | null;
  p_end_time: string | null;
  p_min_years_experience: number;
  p_min_rating: number | null;
  p_transport: string;
  p_max_hourly_rate: number | null;
  p_search_city: string | null;
  p_service_type: ParentSearchFilters["serviceType"];
  p_verified_only: boolean;
  p_favorites_only: boolean;
};

/** Same arguments the results page sends to list_public_sitters_search, plus favorites. */
export function searchBroadcastRpcArgs(filters: ParentSearchFilters): SearchBroadcastRpcArgs {
  const safe = normalizeParentSearchFilters(filters);
  const rpc = toListPublicSittersSearchRpcArgs(safe);
  return {
    p_search_nanny_id: rpc.p_search_nanny_id,
    p_start_time: rpc.p_start_time,
    p_end_time: rpc.p_end_time,
    p_min_years_experience: rpc.p_min_years_experience,
    p_min_rating: rpc.p_min_rating,
    p_transport: rpc.p_transport,
    p_max_hourly_rate: rpc.p_max_hourly_rate,
    p_search_city: rpc.p_search_city,
    p_service_type: rpc.p_service_type,
    p_verified_only: rpc.p_verified_only === true,
    p_favorites_only: safe.favoritesOnly
  };
}

export function searchBroadcastReasonMessage(reason: string | null | undefined): string {
  switch (reason) {
    case "not_authorized":
      return "יש להתחבר מחדש.";
    case "not_parent":
      return "רק הורה יכול לשלוח את הפנייה.";
    case "suspended":
      return "החשבון מושעה.";
    case "invalid":
      return "יש למלא עיר, תאריך ושעות כדי לשלוח.";
    case "no_recipients":
      return "אין בייביסיטריות שאפשר לפנות אליהן לפי החיפוש הזה.";
    case "daily_limit":
      return `אפשר לשלוח עד ${SEARCH_BROADCAST_DAILY_LIMIT} פניות לכולם ביום. פניות אישיות ובקשות משמרת נשארות זמינות.`;
    case "verification_required":
      return "אימות זהות פותח יותר אפשרויות";
    default:
      return "לא ניתן לשלוח את הפנייה כרגע.";
  }
}

type SearchBroadcastRow = {
  ok?: boolean;
  reason?: string | null;
  recipient_count?: number;
  excluded_verified_parent_count?: number;
  broadcast_id?: string | null;
};

export type SearchBroadcastCounts = {
  recipientCount: number;
  excludedVerifiedParentCount: number;
};

export type SearchBroadcastCallResult =
  | (SearchBroadcastCounts & {
      ok: true;
      broadcastId: string | null;
      idempotentReplay: boolean;
    })
  | (SearchBroadcastCounts & {
      ok: false;
      status: number;
      reason: string | null;
      message: string;
    });

function statusForReason(reason: string | null | undefined): number {
  if (reason === "not_authorized") return 401;
  if (reason === "not_parent" || reason === "suspended") return 403;
  if (reason === "daily_limit") return 429;
  if (reason === "verification_required") return 409;
  return 400;
}

function readCount(value: unknown): number | null {
  const count = typeof value === "number" ? value : Number(value ?? 0);
  if (!Number.isInteger(count) || count < 0) return null;
  return count;
}

export function readSearchBroadcastIdempotencyKey(payload: unknown): string | null {
  const body = payload && typeof payload === "object" ? (payload as { idempotencyKey?: unknown }).idempotencyKey : null;
  const key = typeof body === "string" ? body.trim() : "";
  return isSearchBroadcastIdempotencyKey(key) ? key : null;
}

export async function callSearchBroadcast(
  supabase: SupabaseClient,
  rpc: typeof SEARCH_BROADCAST_PREVIEW_RPC | typeof SEARCH_BROADCAST_SUBMIT_RPC,
  filters: ParentSearchFilters,
  idempotencyKey?: string | null
): Promise<SearchBroadcastCallResult> {
  const criteria = validateParentSearchCriteria(filters);
  if (!criteria.ok) {
    return {
      ok: false,
      status: 400,
      reason: "invalid",
      message: criteria.error,
      recipientCount: 0,
      excludedVerifiedParentCount: 0
    };
  }

  if (rpc === SEARCH_BROADCAST_SUBMIT_RPC && !isSearchBroadcastIdempotencyKey(idempotencyKey)) {
    return {
      ok: false,
      status: 400,
      reason: "invalid",
      message: searchBroadcastReasonMessage("invalid"),
      recipientCount: 0,
      excludedVerifiedParentCount: 0
    };
  }

  const args = searchBroadcastRpcArgs(criteria.filters);
  const { data, error } = await supabase.rpc(
    rpc,
    rpc === SEARCH_BROADCAST_SUBMIT_RPC
      ? { ...args, p_idempotency_key: idempotencyKey }
      : args
  );
  if (error) {
    return {
      ok: false,
      status: 400,
      reason: null,
      message: searchBroadcastReasonMessage(null),
      recipientCount: 0,
      excludedVerifiedParentCount: 0
    };
  }

  const row = (data ?? {}) as SearchBroadcastRow;
  const recipientCount = readCount(row.recipient_count);
  const excludedVerifiedParentCount = readCount(row.excluded_verified_parent_count ?? 0);
  if (recipientCount == null || excludedVerifiedParentCount == null) {
    return {
      ok: false,
      status: 400,
      reason: null,
      message: searchBroadcastReasonMessage(null),
      recipientCount: 0,
      excludedVerifiedParentCount: 0
    };
  }

  if (!row.ok) {
    return {
      ok: false,
      status: statusForReason(row.reason),
      reason: row.reason ?? null,
      message: searchBroadcastReasonMessage(row.reason),
      recipientCount,
      excludedVerifiedParentCount
    };
  }

  const broadcastId = typeof row.broadcast_id === "string" && row.broadcast_id.trim()
    ? row.broadcast_id.trim()
    : null;
  return {
    ok: true,
    recipientCount,
    excludedVerifiedParentCount,
    broadcastId,
    idempotentReplay: row.reason === "idempotent_replay"
  };
}

export function readSearchBroadcastFilters(payload: unknown): ParentSearchFilters {
  const body = payload && typeof payload === "object" ? (payload as { filters?: unknown }).filters : null;
  const raw = body && typeof body === "object" ? (body as Partial<ParentSearchFilters>) : null;
  return normalizeParentSearchFilters(raw);
}
