import { createHash } from "node:crypto";
import { validateDemoFeedback } from "./validate";
import type { DemoFeedbackSubmission } from "./types";

export const DEMO_FEEDBACK_MAX_BODY_BYTES = 2048;
export const DEMO_FEEDBACK_RATE_LIMIT = 5;

export type DemoFeedbackWriteResult = "accepted" | "conflict" | "rate_limited";

export type DemoFeedbackWriter = (
  submission: DemoFeedbackSubmission,
  bucketHash: string
) => Promise<DemoFeedbackWriteResult>;

function json(ok: boolean, status: number): Response {
  return new Response(JSON.stringify({ ok }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

function requestHost(request: Request): string {
  const header = (request.headers.get("host") || "").trim().toLowerCase();
  if (header) return header;
  try {
    return new URL(request.url).host.toLowerCase();
  } catch {
    return "";
  }
}

export function isSameOriginDemoFeedbackRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = requestHost(request);
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.host.toLowerCase() === host
      : false;
  } catch {
    return false;
  }
}

/**
 * Vercel sets x-vercel-forwarded-for and the client cannot replace it.
 * Everywhere else, forwarding headers are caller-controlled, so they are ignored
 * and every request shares one bucket. A forged header then cannot open a new bucket.
 */
export function demoFeedbackClientAddress(
  request: Request,
  env: { VERCEL?: string } = { VERCEL: process.env.VERCEL }
): string {
  if (env.VERCEL === "1") {
    const trusted = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    return trusted || "vercel-unknown";
  }
  return "direct";
}

export function demoFeedbackBucketHash(
  request: Request,
  pepper: string,
  env: { VERCEL?: string } = { VERCEL: process.env.VERCEL }
): string {
  return createHash("sha256").update(`${pepper}|${demoFeedbackClientAddress(request, env)}`).digest("hex");
}

async function readLimitedJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  const declared = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > DEMO_FEEDBACK_MAX_BODY_BYTES) return { ok: false, status: 413 };
  if (!request.body) return { ok: false, status: 400 };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > DEMO_FEEDBACK_MAX_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }
  const text = new TextDecoder().decode(concatBytes(chunks));
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400 };
  }
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function handleDemoFeedbackRequest(
  request: Request,
  options: { write: DemoFeedbackWriter; pepper: string | null }
): Promise<Response> {
  if (request.method !== "POST") return json(false, 405);
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("application/json")) return json(false, 415);
  if (!isSameOriginDemoFeedbackRequest(request)) return json(false, 403);
  if (!options.pepper) return json(false, 503);

  const body = await readLimitedJson(request);
  if (!body.ok) return json(false, body.status);
  const parsed = validateDemoFeedback(body.value);
  if (!parsed.ok) return json(false, 400);

  let result: DemoFeedbackWriteResult;
  try {
    result = await options.write(parsed.submission, demoFeedbackBucketHash(request, options.pepper));
  } catch {
    return json(false, 503);
  }
  if (result === "accepted") return json(true, 200);
  if (result === "conflict") return json(false, 409);
  if (result === "rate_limited") return json(false, 429);
  return json(false, 503);
}
