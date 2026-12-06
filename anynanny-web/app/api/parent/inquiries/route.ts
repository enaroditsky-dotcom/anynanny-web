import { NextResponse } from "next/server";
import { listOwnInquiries, requireInquiryRole, submitIntroductoryInquiry } from "@/lib/inquiries/server";

export async function GET(request: Request) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;
  const sitterId = new URL(request.url).searchParams.get("sitterId")?.trim() ?? "";
  const rows = await listOwnInquiries(gate.supabase);
  const row = sitterId ? rows.find((item) => item.sitterId === sitterId) : null;
  if (!row) return NextResponse.json({ inquiry: null });
  return NextResponse.json({
    inquiry: { id: row.id, status: row.status, expiresAt: row.expiresAt }
  });
}

export async function POST(request: Request) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;
  const payload = (await request.json().catch(() => null)) as { sitterId?: string; body?: string } | null;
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
