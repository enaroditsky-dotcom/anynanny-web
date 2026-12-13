import { NextResponse } from "next/server";
import { CONTACT_PHONES_BATCH_LIMIT } from "@/lib/inquiries/contact-phone-batch";
import { formatContactPhoneDisplay } from "@/lib/profile/contact-phone";
import { requireInquiryRole, revealGrantedPhone } from "@/lib/inquiries/server";

const MAX_SITTER_IDS = CONTACT_PHONES_BATCH_LIMIT;
const SITTER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;

  const payload = (await request.json().catch(() => null)) as { sitterIds?: unknown } | null;
  const requested = Array.isArray(payload?.sitterIds) ? payload.sitterIds : [];
  const sitterIds = [
    ...new Set(
      requested
        .map((value) => String(value ?? "").trim())
        .filter((value) => SITTER_ID_RE.test(value))
    )
  ].slice(0, MAX_SITTER_IDS);

  const phones: Record<string, string> = {};
  await Promise.all(
    sitterIds.map(async (sitterId) => {
      const stored = await revealGrantedPhone(gate.supabase, sitterId);
      if (!stored) return;
      const display = formatContactPhoneDisplay(stored);
      if (display) phones[sitterId] = display;
    })
  );

  return NextResponse.json({ phones });
}
