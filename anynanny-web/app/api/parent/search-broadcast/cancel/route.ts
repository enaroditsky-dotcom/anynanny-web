import { NextResponse } from "next/server";
import { SEARCH_BROADCAST_CANCEL_RPC } from "@/lib/broadcast/search-broadcast";
import { requireInquiryRole } from "@/lib/inquiries/server";

export async function POST(request: Request) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;

  const payload = (await request.json().catch(() => null)) as { broadcastId?: unknown } | null;
  const broadcastId = typeof payload?.broadcastId === "string" ? payload.broadcastId.trim() : "";
  if (!broadcastId) {
    return NextResponse.json({ error: "לא ניתן לבטל את הפנייה.", reason: "invalid" }, { status: 400 });
  }

  const { data, error } = await gate.supabase.rpc(SEARCH_BROADCAST_CANCEL_RPC, {
    p_broadcast_id: broadcastId
  });
  if (error) {
    return NextResponse.json({ error: "לא ניתן לבטל את הפנייה." }, { status: 400 });
  }
  const row = (data ?? {}) as { ok?: boolean; reason?: string | null };
  if (!row.ok) {
    return NextResponse.json({ error: "לא ניתן לבטל את הפנייה.", reason: row.reason ?? null }, { status: 400 });
  }
  return NextResponse.json({ closed: true, alreadyClosed: row.reason === "already_closed" });
}
