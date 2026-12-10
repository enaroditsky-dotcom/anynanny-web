import { NextResponse } from "next/server";
import {
  cancelIntroductoryInquiry,
  listOwnInquiries,
  requireInquiryRole,
  submitIntroductoryInquiry,
  toInquiryMessage
} from "@/lib/inquiries/server";
import { selectRelevantOwnInquiry } from "@/lib/inquiries/messages";

export async function GET(request: Request) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;
  const sitterId = new URL(request.url).searchParams.get("sitterId")?.trim() ?? "";
  const rows = await listOwnInquiries(gate.supabase);
  if (!sitterId) {
    return NextResponse.json({ inquiries: rows.map(toInquiryMessage) });
  }
  const row = selectRelevantOwnInquiry(rows, sitterId);
  if (!row) return NextResponse.json({ inquiry: null });
  return NextResponse.json({
    inquiry: { id: row.id, status: row.status, expiresAt: row.expiresAt }
  });
}

export async function POST(request: Request) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;
  const payload = (await request.json().catch(() => null)) as {
    sitterId?: string;
    body?: string;
    inquiryId?: string;
    decision?: string;
  } | null;
  if (payload?.decision === "cancel") {
    const result = await cancelIntroductoryInquiry(gate.supabase, String(payload.inquiryId ?? "").trim());
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 400 });
    return NextResponse.json({ status: result.status });
  }
  const result = await submitIntroductoryInquiry(
    gate.supabase,
    String(payload?.sitterId ?? "").trim(),
    String(payload?.body ?? "")
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: result.status });
  }
  return NextResponse.json({ inquiryId: result.inquiryId, status: "open" });
}
