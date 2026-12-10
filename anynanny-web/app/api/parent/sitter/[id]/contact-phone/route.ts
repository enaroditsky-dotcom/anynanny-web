import { NextResponse } from "next/server";
import { formatContactPhoneDisplay } from "@/lib/profile/contact-phone";
import { requireInquiryRole, revealGrantedPhone } from "@/lib/inquiries/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;
  const { id } = await context.params;
  const sitterId = String(id ?? "").trim();
  if (!sitterId) return NextResponse.json({ phone: null });
  const stored = await revealGrantedPhone(gate.supabase, sitterId);
  if (!stored) return NextResponse.json({ phone: null });
  return NextResponse.json({ phone: formatContactPhoneDisplay(stored) });
}
