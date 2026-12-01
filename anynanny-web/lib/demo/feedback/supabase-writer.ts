import { getSupabaseServiceRoleClient } from "@/lib/supabase/admin";
import type { DemoFeedbackWriteResult } from "./http";
import type { DemoFeedbackSubmission } from "./types";

const RESULTS = new Set<DemoFeedbackWriteResult>(["accepted", "conflict", "rate_limited"]);

/** AnyNanny-Staging. Preview and local development may use only this host. */
export const DEMO_FEEDBACK_STAGING_HOST = "odbpwzoplrgvswkkrhbo.supabase.co";

const SUPABASE_HOST = /^[a-z0-9]{20}\.supabase\.co$/;

export type DemoFeedbackRuntimeEnv = {
  VERCEL?: string;
  VERCEL_ENV?: string;
  DEMO_FEEDBACK_PRODUCTION_HOST?: string;
};

/**
 * Local development and Vercel Preview stay on Staging.
 * Vercel Production must name a different Supabase host explicitly.
 * Any other combination fails closed.
 */
export function demoFeedbackAllowedHost(env: DemoFeedbackRuntimeEnv): string | null {
  if (env.VERCEL !== "1") return DEMO_FEEDBACK_STAGING_HOST;
  if (env.VERCEL_ENV === "preview" || env.VERCEL_ENV === "development") return DEMO_FEEDBACK_STAGING_HOST;
  if (env.VERCEL_ENV !== "production") return null;
  const host = env.DEMO_FEEDBACK_PRODUCTION_HOST?.trim().toLowerCase() ?? "";
  if (!SUPABASE_HOST.test(host) || host === DEMO_FEEDBACK_STAGING_HOST) return null;
  return host;
}

export function isDemoFeedbackUrlAllowed(value: string | undefined, env: DemoFeedbackRuntimeEnv): boolean {
  const allowed = demoFeedbackAllowedHost(env);
  if (!allowed || !value) return false;
  try {
    return new URL(value).host === allowed;
  } catch {
    return false;
  }
}

/** A service-role JWT must name the same project as the allowed host. Other key shapes are rejected. */
export function serviceRoleMatchesHost(key: string | undefined, host: string): boolean {
  if (!key || !SUPABASE_HOST.test(host)) return false;
  const parts = key.split(".");
  if (parts.length !== 3 || !parts[1]) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { ref?: unknown; role?: unknown };
    return payload.role === "service_role" && `${payload.ref}.supabase.co` === host;
  } catch {
    return false;
  }
}

/** Server-only insert through submit_demo_feedback. The service role cannot read or update the table. */
export async function writeDemoFeedbackWithSupabase(
  submission: DemoFeedbackSubmission,
  bucketHash: string
): Promise<DemoFeedbackWriteResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const runtime = {
    VERCEL: process.env.VERCEL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    DEMO_FEEDBACK_PRODUCTION_HOST: process.env.DEMO_FEEDBACK_PRODUCTION_HOST
  };
  if (!isDemoFeedbackUrlAllowed(url, runtime)) {
    throw new Error("DEMO_FEEDBACK_WRITE_FAILED");
  }
  const host = new URL(url ?? "").host;
  if (!serviceRoleMatchesHost(process.env.SUPABASE_SERVICE_ROLE_KEY, host)) {
    throw new Error("DEMO_FEEDBACK_WRITE_FAILED");
  }
  const client = getSupabaseServiceRoleClient();
  const { data, error } = await client.rpc("submit_demo_feedback", {
    p_bucket_hash: bucketHash,
    p_demo_role: submission.demoRole,
    p_entry_source: submission.entrySource,
    p_clarity_rating: submission.clarityRating,
    p_simplicity_rating: submission.simplicityRating,
    p_supports_sitter_rating: submission.supportsSitterRating,
    p_supports_parent_rating: submission.supportsParentRating,
    p_questionnaire_version: submission.questionnaireVersion,
    p_submission_id: submission.submissionId
  });
  if (error || typeof data !== "string" || !RESULTS.has(data as DemoFeedbackWriteResult)) {
    throw new Error("DEMO_FEEDBACK_WRITE_FAILED");
  }
  return data as DemoFeedbackWriteResult;
}
