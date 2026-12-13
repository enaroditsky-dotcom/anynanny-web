import { NextResponse } from "next/server";
import {
  SEARCH_BROADCAST_SUBMIT_RPC,
  callSearchBroadcast,
  readSearchBroadcastFilters,
  readSearchBroadcastIdempotencyKey,
  type SearchBroadcastCallResult
} from "@/lib/broadcast/search-broadcast";
import { requireInquiryRole } from "@/lib/inquiries/server";

function broadcastResponse(result: SearchBroadcastCallResult) {
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.message,
        reason: result.reason,
        recipientCount: result.recipientCount,
        excludedVerifiedParentCount: result.excludedVerifiedParentCount
      },
      { status: result.status }
    );
  }
  return NextResponse.json({
    recipientCount: result.recipientCount,
    excludedVerifiedParentCount: result.excludedVerifiedParentCount,
    broadcastId: result.broadcastId,
    idempotentReplay: result.idempotentReplay
  });
}

export async function POST(request: Request) {
  const gate = await requireInquiryRole("parent");
  if ("response" in gate) return gate.response;

  const payload = await request.json().catch(() => null);
  const result = await callSearchBroadcast(
    gate.supabase,
    SEARCH_BROADCAST_SUBMIT_RPC,
    readSearchBroadcastFilters(payload),
    readSearchBroadcastIdempotencyKey(payload)
  );
  return broadcastResponse(result);
}
