import { parseOwnInquiry, type OwnInquiry } from "@/lib/inquiries/messages";

/** An inquiry still needs a sitter response. Past `expires_at` is expired even if status was not updated yet. */
export function isCurrentlyOpenIntroductoryInquiry(row: OwnInquiry, nowMs = Date.now()): boolean {
  if (row.status !== "open") return false;
  const expiresAt = Date.parse(row.expiresAt);
  if (Number.isFinite(expiresAt) && expiresAt <= nowMs) return false;
  return true;
}

export function openIntroductoryInquiryIdsForSitter(
  rows: readonly unknown[],
  sitterId: string,
  nowMs = Date.now()
): Set<string> {
  const id = sitterId.trim();
  const openIds = new Set<string>();
  if (!id) return openIds;
  for (const row of rows) {
    const inquiry = parseOwnInquiry(row);
    if (!inquiry || inquiry.sitterId !== id) continue;
    if (isCurrentlyOpenIntroductoryInquiry(inquiry, nowMs)) openIds.add(inquiry.id);
  }
  return openIds;
}

export function countOpenIntroductoryInquiriesForSitter(
  rows: readonly unknown[],
  sitterId: string,
  nowMs = Date.now()
): number {
  return openIntroductoryInquiryIdsForSitter(rows, sitterId, nowMs).size;
}
