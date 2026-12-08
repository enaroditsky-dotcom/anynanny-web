import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin/require-admin";
import { normalizeIsraeliMobileForStorage } from "@/lib/profile/contact-phone";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const MODES = new Set(["off", "test", "on"]);
const USER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RequestBody = {
  mode?: unknown;
  participants?: unknown;
  syntheticPhones?: unknown;
};

function isEnabled(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

async function adminState() {
  const supabase = getSupabaseServiceRoleClient();
  const { data, error } = await supabase.rpc("phone_disclosure_admin_state");
  if (error || data == null || typeof data !== "object") return null;
  return data;
}

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  try {
    const state = await adminState();
    if (!state) {
      return NextResponse.json({ error: "Could not read the phone disclosure mode." }, { status: 500 });
    }
    return NextResponse.json(state);
  } catch {
    return NextResponse.json({ error: "Could not read the phone disclosure mode." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let body: RequestBody;
  try {
    body = (await request.json()) as RequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const mode = body.mode === undefined ? null : String(body.mode).trim();
  if (mode !== null && !MODES.has(mode)) {
    return NextResponse.json({ error: "Invalid mode." }, { status: 400 });
  }

  const participantInput = Array.isArray(body.participants) ? body.participants : null;
  const phoneInput = Array.isArray(body.syntheticPhones) ? body.syntheticPhones : null;
  if (body.participants !== undefined && participantInput === null) {
    return NextResponse.json({ error: "Invalid participant." }, { status: 400 });
  }
  if (body.syntheticPhones !== undefined && phoneInput === null) {
    return NextResponse.json({ error: "Invalid synthetic phone." }, { status: 400 });
  }

  const participants: { userId: string; enabled: boolean }[] = [];
  for (const entry of participantInput ?? []) {
    const row = entry as { userId?: unknown; enabled?: unknown };
    const userId = typeof row.userId === "string" ? row.userId.trim() : "";
    const enabled = isEnabled(row.enabled);
    if (!USER_ID.test(userId) || enabled === null) {
      return NextResponse.json({ error: "Invalid participant." }, { status: 400 });
    }
    participants.push({ userId, enabled });
  }

  const syntheticPhones: { phone: string; enabled: boolean }[] = [];
  for (const entry of phoneInput ?? []) {
    const row = entry as { phone?: unknown; enabled?: unknown };
    const enabled = isEnabled(row.enabled);
    const phone = normalizeIsraeliMobileForStorage(typeof row.phone === "string" ? row.phone : "");
    if (!phone || enabled === null) {
      return NextResponse.json({ error: "Invalid synthetic phone." }, { status: 400 });
    }
    syntheticPhones.push({ phone, enabled });
  }

  if (mode === null && participants.length === 0 && syntheticPhones.length === 0) {
    return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  }

  try {
    const supabase = getSupabaseServiceRoleClient();
    for (const change of participants) {
      const { data, error } = await supabase.rpc("set_phone_disclosure_test_participant", {
        p_user_id: change.userId,
        p_enabled: change.enabled
      });
      if (error || !data || (data as { ok?: boolean }).ok !== true) {
        return NextResponse.json({ error: "Could not update test participants." }, { status: 400 });
      }
    }
    for (const change of syntheticPhones) {
      const { data, error } = await supabase.rpc("set_phone_disclosure_synthetic_phone", {
        p_phone: change.phone,
        p_enabled: change.enabled
      });
      if (error || !data || (data as { ok?: boolean }).ok !== true) {
        return NextResponse.json({ error: "Could not update synthetic phones." }, { status: 400 });
      }
    }
    if (mode !== null) {
      const { data, error } = await supabase.rpc("set_phone_disclosure_mode", { p_mode: mode });
      if (error || !data || (data as { ok?: boolean }).ok !== true) {
        return NextResponse.json({ error: "Could not update the phone disclosure mode." }, { status: 400 });
      }
    }
    const state = await adminState();
    return NextResponse.json(state ?? { ok: true, mode });
  } catch {
    return NextResponse.json({ error: "Could not update the phone disclosure mode." }, { status: 500 });
  }
}
