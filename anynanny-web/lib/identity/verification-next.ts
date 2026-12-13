import { searchBroadcastReturnPath } from "@/lib/broadcast/search-broadcast-rules";

const ALLOWED_NEXT = new Set([
  "/parent/profile",
  "/parent/dashboard",
  "/parent/onboarding",
  "/sitter/profile",
  "/sitter/dashboard",
  "/sitter/onboarding"
]);

/**
 * Didit and the legacy card flow return only to a known in-app path.
 * A parent search-results URL is allowed so verification can come back to
 * the same search. That return does not submit a broadcast.
 */
export function resolveIdentityVerificationNext(
  role: string,
  raw: string | null | undefined
): string {
  const value = String(raw ?? "").trim();
  if (ALLOWED_NEXT.has(value)) return value;
  if (role !== "sitter") {
    const searchReturn = searchBroadcastReturnPath(value);
    if (searchReturn) return searchReturn;
  }
  return role === "sitter" ? "/sitter/profile" : "/parent/profile";
}
