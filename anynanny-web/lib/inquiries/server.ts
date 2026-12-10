import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isProfileRole, PROFILES_TABLE } from "@/lib/supabase/profiles";
import { normalizeIsraeliMobileForStorage } from "@/lib/profile/contact-phone";
import { inquiryBodyError, inquiryReasonMessage, parseOwnInquiry, type OwnInquiry } from "@/lib/inquiries/messages";

type RoleGate =
  | { supabase: SupabaseClient; userId: string }
  | { response: NextResponse };

export async function requireInquiryRole(role: "parent" | "sitter"): Promise<RoleGate> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { response: NextResponse.json({ error: "Server misconfigured" }, { status: 500 }) };
  }
  const {
    data: { user },
    error
  } = await supabase.auth.getUser();
  if (error || !user) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const { data: profile } = await supabase.from(PROFILES_TABLE).select("role").eq("id", user.id).maybeSingle();
  if (!isProfileRole(profile?.role) || profile.role !== role) {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { supabase, userId: user.id };
}

export async function submitIntroductoryInquiry(
  supabase: SupabaseClient,
  sitterId: string,
  body: string
): Promise<{ ok: true; inquiryId: string } | { ok: false; message: string; status: number }> {
  const invalid = inquiryBodyError(body);
  if (!sitterId || invalid) {
    return { ok: false, message: invalid || "לא ניתן לשלוח את הפנייה.", status: 400 };
  }
  const { data, error } = await supabase.rpc("submit_introductory_inquiry", {
    p_sitter_id: sitterId,
    p_body: body.trim()
  });
  if (error) {
    return { ok: false, message: "לא ניתן לשלוח את הפנייה.", status: 400 };
  }
  const row = (data ?? {}) as { ok?: boolean; reason?: string | null; inquiry_id?: string | null };
  if (!row.ok || !row.inquiry_id) {
    return { ok: false, message: inquiryReasonMessage(row.reason), status: 400 };
  }
  return { ok: true, inquiryId: row.inquiry_id };
}

export async function listOwnInquiries(supabase: SupabaseClient): Promise<OwnInquiry[]> {
  const { data, error } = await supabase.rpc("list_my_inquiries");
  if (error || !Array.isArray(data)) return [];
  return data.map(parseOwnInquiry).filter((row): row is OwnInquiry => Boolean(row));
}

export async function respondToInquiry(
  supabase: SupabaseClient,
  inquiryId: string,
  decision: string
): Promise<{ ok: true; status: string } | { ok: false; message: string }> {
  if (decision !== "acknowledge" && decision !== "decline") {
    return { ok: false, message: inquiryReasonMessage("invalid") };
  }
  const { data, error } = await supabase.rpc("respond_introductory_inquiry", {
    p_inquiry_id: inquiryId,
    p_decision: decision
  });
  if (error) return { ok: false, message: "לא ניתן לעדכן את הפנייה." };
  const row = (data ?? {}) as { ok?: boolean; reason?: string | null; status?: string | null };
  if (!row.ok || !row.status) return { ok: false, message: inquiryReasonMessage(row.reason) };
  return { ok: true, status: row.status };
}

export async function cancelIntroductoryInquiry(
  supabase: SupabaseClient,
  inquiryId: string
): Promise<{ ok: true; status: string } | { ok: false; message: string }> {
  if (!inquiryId) return { ok: false, message: inquiryReasonMessage("invalid") };
  const { data, error } = await supabase.rpc("cancel_introductory_inquiry", {
    p_inquiry_id: inquiryId
  });
  if (error) return { ok: false, message: "לא ניתן לבטל את הפנייה." };
  const row = (data ?? {}) as { ok?: boolean; reason?: string | null; status?: string | null };
  if (!row.ok || !row.status) return { ok: false, message: inquiryReasonMessage(row.reason) };
  return { ok: true, status: row.status };
}

export function toInquiryMessage(row: OwnInquiry) {
  return {
    id: row.id,
    status: row.status,
    body: row.body,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    sitterId: row.sitterId,
    counterpartName: row.counterpartName,
    counterpartPublicId: row.counterpartPublicId,
    lastMessageAt: row.lastMessageAt,
    lastMessagePreview: row.lastMessagePreview,
    unread: row.unread
  };
}

export async function revealGrantedPhone(
  supabase: SupabaseClient,
  sitterId: string
): Promise<string | null> {
  const { data, error } = await supabase.rpc("reveal_granted_contact_phone", {
    p_sitter_id: sitterId
  });
  if (error) return null;
  const row = (data ?? {}) as { ok?: boolean; phone?: string | null };
  if (!row.ok || !row.phone) return null;
  return normalizeIsraeliMobileForStorage(row.phone);
}
