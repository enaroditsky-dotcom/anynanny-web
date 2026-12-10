import { handleDemoFeedbackRequest } from "@/lib/demo/feedback/http";
import { writeDemoFeedbackWithSupabase } from "@/lib/demo/feedback/supabase-writer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return handleDemoFeedbackRequest(request, {
    write: writeDemoFeedbackWithSupabase,
    pepper: process.env.DEMO_FEEDBACK_RATE_PEPPER?.trim() || null
  });
}
