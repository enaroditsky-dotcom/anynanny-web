import { NextResponse } from "next/server";
import { SEARCH_BROADCAST_RESPOND_RPC } from "@/lib/broadcast/search-broadcast";
import { requireInquiryRole } from "@/lib/inquiries/server";

const DECISIONS = new Set(["interested", "declined"]);

export async function POST(request: Request) {
  const gate = await requireInquiryRole("sitter");
  if ("response" in gate) return gate.response;

  const payload = (await request.json().catch(() => null)) as {
    broadcastId?: unknown;
    decision?: unknown;
  } | null;
  const broadcastId = typeof payload?.broadcastId === "string" ? payload.broadcastId.trim() : "";
  const decision = typeof payload?.decision === "string" ? payload.decision.trim() : "";
  if (!broadcastId || !DECISIONS.has(decision)) {
    return NextResponse.json({ error: "לא ניתן לשלוח את התשובה.", reason: "invalid" }, { status: 400 });
  }

  const { data, error } = await gate.supabase.rpc(SEARCH_BROADCAST_RESPOND_RPC, {
    p_broadcast_id: broadcastId,
    p_decision: decision
  });
  if (error) {
    return NextResponse.json({ error: "לא ניתן לשלוח את התשובה." }, { status: 400 });
  }
  const row = (data ?? {}) as { ok?: boolean; reason?: string | null; decision?: string | null };
  if (!row.ok) {
    const status = row.reason === "not_authorized" ? 401 : row.reason === "suspended" || row.reason === "blocked" ? 403 : 400;
    return NextResponse.json({ error: "לא ניתן לשלוח את התשובה.", reason: row.reason ?? null }, { status });
  }
  return NextResponse.json({
    decision: row.decision ?? decision,
    idempotentReplay: row.reason === "idempotent_replay"
  });
}
