import { NextResponse } from "next/server";
import { listOwnInquiries, requireInquiryRole, respondToInquiry } from "@/lib/inquiries/server";

export async function GET() {
  const gate = await requireInquiryRole("sitter");
  if ("response" in gate) return gate.response;
  const rows = await listOwnInquiries(gate.supabase);
  return NextResponse.json({
    inquiries: rows.map((row) => ({
      id: row.id,
      status: row.status,
      body: row.body,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      counterpartName: row.counterpartName
    }))
  });
}

export async function POST(request: Request) {
  const gate = await requireInquiryRole("sitter");
  if ("response" in gate) return gate.response;
  const payload = (await request.json().catch(() => null)) as { inquiryId?: string; decision?: string } | null;
  const result = await respondToInquiry(
    gate.supabase,
    String(payload?.inquiryId ?? "").trim(),
    String(payload?.decision ?? "").trim()
  );
  if (!result.ok) return NextResponse.json({ error: result.message }, { status: 400 });
  return NextResponse.json({ status: result.status });
}
