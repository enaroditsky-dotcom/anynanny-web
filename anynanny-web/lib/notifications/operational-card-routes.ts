/** Dashboard pages already show local payment/shift/booking status. */
const SUPPRESSED_OPERATIONAL_CARD_ROUTES = ["/parent/dashboard", "/sitter/dashboard"] as const;

export function normalizeOperationalCardPathname(pathname: string | null | undefined): string {
  const raw = String(pathname ?? "").trim();
  if (!raw) return "";
  let path = raw;
  try {
    path = decodeURIComponent(raw);
  } catch {
    path = raw;
  }
  const withoutSearch = path.split(/[?#]/, 1)[0] ?? "";
  if (withoutSearch.length > 1) {
    return withoutSearch.replace(/\/+$/, "") || "/";
  }
  return withoutSearch;
}

export function isOperationalCardsSuppressedRoute(pathname: string | null | undefined): boolean {
  const path = normalizeOperationalCardPathname(pathname);
  return (SUPPRESSED_OPERATIONAL_CARD_ROUTES as readonly string[]).includes(path);
}

/**
 * Search Broadcast requests stay visible on the sitter dashboard.
 * Cancellation notices are not requests and stay on the ordinary path.
 * Inquiry, booking, and admin cards are unchanged.
 */
export function isSearchBroadcastExemptFromOperationalCardSuppression(args: {
  kind?: string | null;
  dedupeKey?: unknown;
  payload?: { status?: unknown } | null;
}): boolean {
  if (String(args.kind ?? "").trim() !== "search_broadcast") return false;
  if (String(args.dedupeKey ?? "").startsWith("cancel:")) return false;
  if (String(args.payload?.status ?? "") === "cancelled") return false;
  return true;
}
