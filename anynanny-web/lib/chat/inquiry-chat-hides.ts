import type { SupabaseClient } from "@supabase/supabase-js";
import { INQUIRY_CHAT_HIDES_TABLE } from "@/lib/chat/chat-visibility";
import { isPostgrestSchemaDriftError, readSupabaseErrorMessage } from "@/lib/supabase/postgrest-schema";

export async function loadInquiryChatHides(
  supabase: SupabaseClient,
  userId: string,
  inquiryIds: string[]
): Promise<Map<string, string>> {
  const hides = new Map<string, string>();
  const uid = userId.trim();
  const ids = inquiryIds.map((id) => id.trim()).filter(Boolean);
  if (!uid || ids.length === 0) return hides;

  const { data, error } = await supabase
    .from(INQUIRY_CHAT_HIDES_TABLE)
    .select("inquiry_id, hidden_at")
    .eq("user_id", uid)
    .in("inquiry_id", ids);

  if (error) {
    if (!isPostgrestSchemaDriftError(readSupabaseErrorMessage(error))) {
      console.warn("[chat-inbox] inquiry chat hides:", readSupabaseErrorMessage(error));
    }
    return hides;
  }

  for (const row of data ?? []) {
    const inquiryId = String((row as { inquiry_id?: string }).inquiry_id ?? "").trim();
    const hiddenAt = String((row as { hidden_at?: string }).hidden_at ?? "").trim();
    if (inquiryId && hiddenAt) hides.set(inquiryId, hiddenAt);
  }
  return hides;
}

/** Hide this inquiry conversation for the signed-in user. Messages stay in the database. */
export async function hideInquiryChatForUser(
  supabase: SupabaseClient,
  inquiryId: string,
  userId: string
): Promise<{ error: string | null }> {
  const id = inquiryId.trim();
  const uid = userId.trim();
  if (!id || !uid) {
    return { error: "לא הצלחנו להסתיר את השיחה. נסו שוב." };
  }

  const { error } = await supabase.from(INQUIRY_CHAT_HIDES_TABLE).upsert(
    {
      user_id: uid,
      inquiry_id: id,
      hidden_at: new Date().toISOString()
    },
    { onConflict: "user_id,inquiry_id" }
  );

  if (error) {
    return { error: "לא הצלחנו להסתיר את השיחה. נסו שוב." };
  }
  return { error: null };
}
