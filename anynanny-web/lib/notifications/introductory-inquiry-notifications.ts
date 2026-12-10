import type { CanonicalNotificationPayload } from "@/lib/notifications/kinds";

export type IntroductoryInquiryNotice = {
  id: string;
  kind: string;
  payload: CanonicalNotificationPayload;
  created_at: string;
  read_at: string | null;
  dedupe_key: string | null;
};

/** Sitter-facing "new inquiry" rows. Parent status updates use acknowledged, declined, or expired. */
export function isOpenIntroductoryInquiryNotification(args: {
  kind?: string | null;
  payload?: CanonicalNotificationPayload | null;
}): boolean {
  if (String(args.kind ?? "").trim() !== "introductory_inquiry") return false;
  return String(args.payload?.status ?? "").trim() === "open";
}

export function introductoryInquiryId(args: {
  payload?: CanonicalNotificationPayload | null;
  dedupeKey?: unknown;
  dedupe_key?: unknown;
}): string {
  const fromPayload = String(args.payload?.inquiry_id ?? "").trim();
  if (fromPayload) return fromPayload;
  const key = String(args.dedupe_key ?? args.dedupeKey ?? "").trim();
  if (!key || key.includes(":")) return "";
  return key;
}

function sortNewestFirst<T extends { id: string; created_at: string }>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id.localeCompare(a.id)
  );
}

/** One unread card per inquiry that is still open. Handled and expired inquiries drop out. */
export function selectActionableIntroductoryInquiryNotifications<T extends IntroductoryInquiryNotice>(
  rows: readonly T[],
  openInquiryIds: ReadonlySet<string>
): T[] {
  const newest = new Map<string, T>();
  for (const row of rows) {
    if (row.read_at) continue;
    if (!isOpenIntroductoryInquiryNotification(row)) continue;
    const inquiryId = introductoryInquiryId(row);
    if (!inquiryId || !openInquiryIds.has(inquiryId)) continue;
    const existing = newest.get(inquiryId);
    if (
      !existing ||
      String(row.created_at).localeCompare(String(existing.created_at)) > 0 ||
      (String(row.created_at) === String(existing.created_at) && row.id.localeCompare(existing.id) > 0)
    ) {
      newest.set(inquiryId, row);
    }
  }
  return sortNewestFirst([...newest.values()]);
}

/**
 * Dashboard entry replaces the inquiry cards with the current unread open set.
 * A later refresh keeps that card when the inquiry is still open, and removes it when it is not.
 * Other notification kinds are left in place.
 */
export function mergeSitterIntroductoryInquiryNotifications<T extends IntroductoryInquiryNotice>(args: {
  current: readonly T[];
  loaded: readonly T[];
  loadHistorical: boolean;
}): T[] {
  const actionable = selectActionableIntroductoryInquiryNotifications(
    args.loaded,
    new Set(args.loaded.map((row) => introductoryInquiryId(row)).filter((id) => id.length > 0))
  );
  const rest = args.current.filter((row) => row.kind !== "introductory_inquiry");
  const inquiries = args.loadHistorical
    ? actionable
    : actionable.filter((row) =>
        args.current.some(
          (existing) =>
            existing.kind === "introductory_inquiry" &&
            introductoryInquiryId(existing) === introductoryInquiryId(row)
        )
      );
  return sortNewestFirst([...rest, ...inquiries]);
}
