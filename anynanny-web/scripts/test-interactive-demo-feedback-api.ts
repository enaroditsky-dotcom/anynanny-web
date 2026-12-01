import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEMO_FEEDBACK_MAX_BODY_BYTES,
  DEMO_FEEDBACK_RATE_LIMIT,
  demoFeedbackBucketHash,
  handleDemoFeedbackRequest,
  type DemoFeedbackWriteResult,
  type DemoFeedbackWriter
} from "../lib/demo/feedback/http";
import { decideDemoFeedbackWrite } from "../lib/demo/feedback/persist-decision";
import {
  demoFeedbackAllowedHost,
  isDemoFeedbackUrlAllowed,
  serviceRoleMatchesHost
} from "../lib/demo/feedback/supabase-writer";
import { createDemoSubmissionId } from "../lib/demo/feedback/submission-id";
import { validateDemoFeedback } from "../lib/demo/feedback/validate";
import { DEMO_QUESTIONNAIRE_VERSION, type DemoFeedbackSubmission } from "../lib/demo/feedback/types";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const submissionId = "8d8a5b2e-1c3a-4b7e-8f1a-2b6c9d0e4f11";
const otherId = "91c2d4e6-7a8b-4c9d-8e0f-1a2b3c4d5e6f";

function payload(overrides: Partial<DemoFeedbackSubmission> = {}): DemoFeedbackSubmission {
  return {
    demoRole: "parent",
    entrySource: "direct",
    clarityRating: 5,
    simplicityRating: 4,
    supportsSitterRating: true,
    supportsParentRating: false,
    questionnaireVersion: DEMO_QUESTIONNAIRE_VERSION,
    submissionId,
    ...overrides
  };
}

function createWriter() {
  const rows: DemoFeedbackSubmission[] = [];
  const hits = new Map<string, number>();
  let fail = false;
  const write: DemoFeedbackWriter = async (submission, bucketHash) => {
    if (fail) throw new Error("database unavailable");
    const existing = rows.find((row) => row.submissionId === submission.submissionId) ?? null;
    const decision = decideDemoFeedbackWrite(existing, submission);
    if (decision === "accepted") return "accepted";
    if (decision === "conflict") return "conflict";
    const count = (hits.get(bucketHash) ?? 0) + 1;
    hits.set(bucketHash, count);
    if (count > DEMO_FEEDBACK_RATE_LIMIT) return "rate_limited";
    rows.push(submission);
    return "accepted";
  };
  return {
    rows,
    write,
    setFail(next: boolean) {
      fail = next;
    }
  };
}

function post(body: string, headers: Record<string, string> = {}, method = "POST") {
  return new Request("http://127.0.0.1:5190/api/demo/feedback", {
    method,
    headers: {
      "content-type": "application/json",
      origin: "http://127.0.0.1:5190",
      ...headers
    },
    body: method === "GET" ? undefined : body
  });
}

async function send(writer: DemoFeedbackWriter, body: unknown, headers?: Record<string, string>, pepper: string | null = "pepper") {
  const request = post(typeof body === "string" ? body : JSON.stringify(body), headers);
  const response = await handleDemoFeedbackRequest(request, { write: writer, pepper });
  const json = (await response.json()) as { ok: boolean };
  return { status: response.status, json };
}

async function main() {
  const db = createWriter();
  const saved = await send(db.write, payload());
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.json, { ok: true });
  assert.equal(db.rows.length, 1);

  const sitter = await send(db.write, payload({ demoRole: "sitter", entrySource: "app", submissionId: otherId }));
  assert.equal(sitter.status, 200);
  assert.equal(db.rows.length, 2);
  assert.equal(db.rows[1]?.demoRole, "sitter");

  const retry = await send(db.write, payload());
  assert.equal(retry.status, 200);
  assert.deepEqual(retry.json, { ok: true });
  assert.equal(db.rows.length, 2);

  const conflict = await send(db.write, payload({ clarityRating: 1 }));
  assert.equal(conflict.status, 409);
  assert.deepEqual(conflict.json, { ok: false });
  assert.equal(db.rows[0]?.clarityRating, 5);

  assert.equal((await send(db.write, payload({ clarityRating: 0 }))).status, 400);
  assert.equal((await send(db.write, payload({ simplicityRating: 6 }))).status, 400);
  assert.equal((await send(db.write, { demoRole: "parent" })).status, 400);
  assert.equal((await send(db.write, payload({ demoRole: "admin" as "parent" }))).status, 400);
  assert.equal((await send(db.write, payload({ entrySource: "email" as "direct" }))).status, 400);
  assert.equal((await send(db.write, { ...payload(), email: "person@example.com" })).status, 400);
  assert.equal((await send(db.write, { ...payload(), userId: "user-1" })).status, 400);
  assert.equal(db.rows.length, 2);

  const foreign = await send(db.write, payload({ submissionId: "a1b2c3d4-e5f6-4789-8abc-def012345678" }), {
    origin: "https://evil.example"
  });
  assert.equal(foreign.status, 403);
  assert.equal(db.rows.length, 2);

  const missingPepper = await send(db.write, payload({ submissionId: "b1b2c3d4-e5f6-4789-8abc-def012345678" }), {}, null);
  assert.equal(missingPepper.status, 503);

  const get = await handleDemoFeedbackRequest(post("{}", {}, "GET"), { write: db.write, pepper: "pepper" });
  assert.equal(get.status, 405);

  const textType = await handleDemoFeedbackRequest(post("{}", { "content-type": "text/plain" }), {
    write: db.write,
    pepper: "pepper"
  });
  assert.equal(textType.status, 415);

  const huge = await send(db.write, "x".repeat(DEMO_FEEDBACK_MAX_BODY_BYTES + 1));
  assert.equal(huge.status, 413);

  db.setFail(true);
  const failed = await send(db.write, payload({ submissionId: "c1b2c3d4-e5f6-4789-8abc-def012345678" }));
  assert.equal(failed.status, 503);
  assert.deepEqual(failed.json, { ok: false });
  db.setFail(false);
  const recovered = await send(db.write, payload({ submissionId: "c1b2c3d4-e5f6-4789-8abc-def012345678" }));
  assert.equal(recovered.status, 200);
  assert.equal(db.rows.length, 3);

  const limited = createWriter();
  for (let index = 0; index < DEMO_FEEDBACK_RATE_LIMIT; index += 1) {
    const id = `d1b2c3d4-e5f6-4789-8abc-def01234567${index}`;
    const result = await send(limited.write, payload({ submissionId: id }));
    assert.equal(result.status, 200);
  }
  const blocked = await send(limited.write, payload({ submissionId: "e1b2c3d4-e5f6-4789-8abc-def012345678" }));
  assert.equal(blocked.status, 429);
  assert.equal(limited.rows.length, DEMO_FEEDBACK_RATE_LIMIT);
  const sameAfterLimit = await send(limited.write, payload({ submissionId: "d1b2c3d4-e5f6-4789-8abc-def012345670" }));
  assert.equal(sameAfterLimit.status, 200);

  const spoofed = new Request("http://127.0.0.1:5190/api/demo/feedback", {
    headers: { "x-forwarded-for": "203.0.113.8", "x-real-ip": "203.0.113.9", "x-vercel-forwarded-for": "198.51.100.20" }
  });
  const rotated = new Request("http://127.0.0.1:5190/api/demo/feedback", {
    headers: { "x-forwarded-for": "198.51.100.77", "x-real-ip": "198.51.100.78", "x-vercel-forwarded-for": "198.51.100.21" }
  });
  const localA = demoFeedbackBucketHash(spoofed, "pepper", {});
  const localB = demoFeedbackBucketHash(rotated, "pepper", {});
  assert.equal(localA.length, 64);
  assert.equal(localA, localB);
  assert.equal(localA.includes("203.0.113.8"), false);
  const vercelA = demoFeedbackBucketHash(spoofed, "pepper", { VERCEL: "1" });
  const vercelSameClient = demoFeedbackBucketHash(
    new Request("http://127.0.0.1:5190/api/demo/feedback", {
      headers: { "x-forwarded-for": "203.0.113.99, 198.51.100.20", "x-real-ip": "203.0.113.1", "x-vercel-forwarded-for": "198.51.100.20" }
    }),
    "pepper",
    { VERCEL: "1" }
  );
  const vercelB = demoFeedbackBucketHash(rotated, "pepper", { VERCEL: "1" });
  assert.equal(vercelA, vercelSameClient);
  assert.notEqual(vercelA, vercelB);
  assert.equal(vercelA.includes("198.51.100.20"), false);

  const migration = read("supabase/migrations/20261130173000_anonymous_demo_feedback.sql");
  assert.doesNotMatch(migration, /update\s+public\.demo_feedback/i);
  assert.doesNotMatch(migration, /references\s+(auth|public)\.(users|profiles|bookings)/i);
  assert.doesNotMatch(migration, /schema\s+private\b/);
  assert.match(migration, /create schema if not exists demo_feedback_private/);
  assert.match(migration, /revoke all on schema demo_feedback_private from public/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /p_demo_role is null/);
  assert.match(migration, /p_entry_source is null/);
  assert.match(migration, /pg_catalog\.date_part\('epoch', pg_catalog\.now\(\)\)/);
  assert.doesNotMatch(migration, /extract\s*\(/i);
  assert.match(migration, /pg_catalog\.pg_advisory_xact_lock/);
  assert.match(migration, /revoke all on function public\.submit_demo_feedback\(text, text, text, integer, integer, boolean, boolean, integer, uuid\) from public/);
  assert.match(migration, /revoke all on function public\.submit_demo_feedback\(text, text, text, integer, integer, boolean, boolean, integer, uuid\) from anon/);
  assert.match(migration, /revoke all on function public\.submit_demo_feedback\(text, text, text, integer, integer, boolean, boolean, integer, uuid\) from authenticated/);
  assert.match(migration, /grant execute on function public\.submit_demo_feedback/);
  assert.doesNotMatch(migration, /grant execute on function public\.submit_demo_feedback[\s\S]*to (public|anon|authenticated)/);
  assert.match(migration, /hits - 1/);
  const retention = read("supabase/migrations/20261130184500_anonymous_demo_feedback_retention.sql");
  assert.match(retention, /interval '24 months'/);
  assert.match(retention, /interval '24 hours'/);
  assert.match(retention, /anynanny-demo-feedback-retention/);
  assert.match(retention, /revoke all on function public\.purge_anonymous_demo_feedback\(\) from anon/);
  const policy = read("components/legal/privacy-policy-document.tsx");
  assert.doesNotMatch(policy, /privacy-policy-demo-feedback-draft|שאלון התנסות אנונימי/);
  assert.match(read("lib/legal/privacy-policy-demo-feedback-draft.ts"), /1\.3-draft/);
  assert.doesNotMatch(read("lib/demo/feedback/submission-id.ts"), /Math\.random/);
  assert.doesNotMatch(read("components/demo/interactive-demo-app.tsx"), /crypto\.randomUUID/);
  const fallbackId = createDemoSubmissionId({
    getRandomValues(bytes) {
      bytes.fill(0xab);
      return bytes;
    }
  });
  assert.equal(validateDemoFeedback({ ...payload(), submissionId: fallbackId }).ok, true);
  assert.match(fallbackId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.throws(() => createDemoSubmissionId({}), /DEMO_SUBMISSION_ID_UNAVAILABLE/);

  const route = read("app/api/demo/feedback/route.ts");
  assert.match(route, /export async function POST/);
  assert.doesNotMatch(route, /export async function (GET|PUT|PATCH|DELETE)/);
  assert.doesNotMatch(route, /console\.(log|info|error|debug)/);
  const writer = read("lib/demo/feedback/supabase-writer.ts");
  const stagingUrl = "https://odbpwzoplrgvswkkrhbo.supabase.co";
  const productionHost = "aaaaaaaaaaaaaaaaaaaa.supabase.co";
  const productionUrl = `https://${productionHost}`;
  assert.equal(demoFeedbackAllowedHost({}), "odbpwzoplrgvswkkrhbo.supabase.co");
  assert.equal(isDemoFeedbackUrlAllowed(stagingUrl, {}), true);
  assert.equal(isDemoFeedbackUrlAllowed(productionUrl, { VERCEL_ENV: "production" }), false);
  assert.equal(isDemoFeedbackUrlAllowed(productionUrl, { VERCEL: "1", VERCEL_ENV: "preview", DEMO_FEEDBACK_PRODUCTION_HOST: productionHost }), false);
  assert.equal(isDemoFeedbackUrlAllowed(stagingUrl, { VERCEL: "1", VERCEL_ENV: "preview" }), true);
  assert.equal(isDemoFeedbackUrlAllowed(stagingUrl, { VERCEL: "1", VERCEL_ENV: "production", DEMO_FEEDBACK_PRODUCTION_HOST: productionHost }), false);
  assert.equal(isDemoFeedbackUrlAllowed(productionUrl, { VERCEL: "1", VERCEL_ENV: "production" }), false);
  assert.equal(isDemoFeedbackUrlAllowed(productionUrl, { VERCEL: "1", VERCEL_ENV: "production", DEMO_FEEDBACK_PRODUCTION_HOST: "odbpwzoplrgvswkkrhbo.supabase.co" }), false);
  assert.equal(isDemoFeedbackUrlAllowed(productionUrl, { VERCEL: "1", VERCEL_ENV: "production", DEMO_FEEDBACK_PRODUCTION_HOST: productionHost }), true);
  assert.equal(demoFeedbackAllowedHost({ VERCEL: "1" }), null);
  const stagingKey = `e30.${Buffer.from(JSON.stringify({ role: "service_role", ref: "odbpwzoplrgvswkkrhbo" })).toString("base64url")}.sig`;
  const productionKey = `e30.${Buffer.from(JSON.stringify({ role: "service_role", ref: "aaaaaaaaaaaaaaaaaaaa" })).toString("base64url")}.sig`;
  assert.equal(serviceRoleMatchesHost(stagingKey, "odbpwzoplrgvswkkrhbo.supabase.co"), true);
  assert.equal(serviceRoleMatchesHost(productionKey, "odbpwzoplrgvswkkrhbo.supabase.co"), false);
  assert.equal(serviceRoleMatchesHost("sb_secret_example", "odbpwzoplrgvswkkrhbo.supabase.co"), false);
  assert.match(writer, /isDemoFeedbackUrlAllowed/);
  assert.match(writer, /serviceRoleMatchesHost/);
  assert.match(writer, /rpc\("submit_demo_feedback"/);
  assert.doesNotMatch(writer, /\.from\(\s*["']|console\.(log|info|error|debug)|getUser\(/);
  assert.doesNotMatch(read("lib/demo/feedback/http.ts"), /console\.(log|info|error|debug)/);
  assert.doesNotMatch(`${route}\n${writer}`, /lib\/demo\/simulation|lib\/ratings|lib\/billing|lib\/bookings/);

  const form = read("components/demo/demo-feedback-form.tsx");
  assert.match(form, /disabled=\{!ready \|\| pending\}/);
  assert.match(form, /submissionId/);
  assert.doesNotMatch(form, /setAnswers\(EMPTY\)/);

  console.log("interactive demo feedback API checks passed (mocked writer; SQL was not executed)");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
