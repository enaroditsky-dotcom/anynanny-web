import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appDrawerDemoLink } from "../lib/navigation/app-side-drawer-destinations";
import { SITE_NAV_ITEMS } from "../lib/marketing/site-nav";
import { INTERACTIVE_DEMO_ENTRY_LABEL, interactiveDemoEntryHref } from "../lib/demo/shell/entry-link";
import { DEMO_INTRO_CHAT, DEMO_INTRO_DISCLAIMER, DEMO_INTRO_START, DEMO_INTRO_WHATSAPP } from "../lib/demo/shell/introduction-copy";
import { returnToRoleSelection } from "../lib/demo/shell/parent-flow";
import { demoFeedbackEntrySource } from "../lib/demo/feedback/entry-source";
import { createMemoryFeedbackStore } from "../lib/demo/feedback/memory-store";
import { isDemoStarRating, validateDemoFeedback } from "../lib/demo/feedback/validate";
import { DEMO_QUESTIONNAIRE_VERSION } from "../lib/demo/feedback/types";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

assert.equal(INTERACTIVE_DEMO_ENTRY_LABEL, "🎬 לנסות דמו");
assert.equal(appDrawerDemoLink("parent").label, "לנסות דמו");
assert.equal(appDrawerDemoLink("parent").href, interactiveDemoEntryHref("/parent/dashboard"));
assert.equal(appDrawerDemoLink("sitter").label, "לנסות דמו");
assert.equal(appDrawerDemoLink("sitter").href, interactiveDemoEntryHref("/sitter/dashboard"));
const marketing = SITE_NAV_ITEMS.find((item) => item.id === "interactive-demo");
assert.equal(marketing && marketing.type === "link" ? marketing.label : "", INTERACTIVE_DEMO_ENTRY_LABEL);
assert.equal(marketing && marketing.type === "link" && marketing.destination.kind === "href" ? marketing.destination.href : "", "/interactive-demo");

assert.match(DEMO_INTRO_CHAT, /בבקשת המשמרת/);
assert.match(DEMO_INTRO_CHAT, /יממה/);
assert.match(DEMO_INTRO_WHATSAPP, /מרגע אישור המשמרת/);
assert.match(DEMO_INTRO_WHATSAPP, /הבקשה ממתינה/);
assert.match(DEMO_INTRO_WHATSAPP, /נדחתה/);
assert.match(DEMO_INTRO_WHATSAPP, /לא סוגרת שיחת WhatsApp/);
assert.match(DEMO_INTRO_WHATSAPP, /מחוץ לאפליקציה/);
assert.doesNotMatch(DEMO_INTRO_WHATSAPP, /במהלך בקשת משמרת או משמרת פעילה/);
assert.equal(DEMO_INTRO_START, "להתחלת הדמו");
assert.equal(DEMO_INTRO_DISCLAIMER, "כל הפעולות בדמו הן להמחשה בלבד.");

const app = read("components/demo/interactive-demo-app.tsx");
const intro = read("components/demo/demo-introduction.tsx");
const form = read("components/demo/demo-feedback-form.tsx");
const parentCompletion = read("components/demo/demo-shift-stage.tsx");
const sitterCompletion = read("components/demo/demo-sitter-lifecycle.tsx");
assert.match(app, /showIntro/);
assert.match(app, /DemoIntroduction/);
assert.ok(app.indexOf("DemoIntroduction") < app.indexOf("DemoRoleScreen"));
assert.match(app, /onStart=\{\(\) => setIntroSeen\(true\)\}/);
assert.match(app, /setIntroSeen\(true\)/);
assert.doesNotMatch(app, /setIntroSeen\(false\)/);
assert.match(intro, /data-testid="demo-start"/);
assert.match(parentCompletion, /onOpenFeedback/);
assert.match(sitterCompletion, /onOpenFeedback/);
assert.match(app, /onOpenFeedback: openFeedback/);
assert.match(app, /openSitterProfile/);
assert.doesNotMatch(app, /inspectBookedSitter|onInspect/);
assert.doesNotMatch(read("lib/demo/shell/parent-flow.ts"), /inspectBookedSitter/);
const actions = read("components/demo/demo-completion-actions.tsx");
const summary = read("components/session/session-final-summary.tsx");
assert.match(actions, /data-testid="demo-open-feedback"/);
assert.match(actions, /DEMO_COMPLETION_FINISH/);
assert.doesNotMatch(`${actions}\n${parentCompletion}\n${sitterCompletion}`, /לפרופיל המעודכן|demo-inspect-profile|סיום וסגירה/);
assert.doesNotMatch(parentCompletion, /SessionFinalSummary|המשמרת הסתיימה!/);
assert.doesNotMatch(sitterCompletion, /SessionFinalSummary|המשמרת הסתיימה!/);
assert.match(parentCompletion, /DemoCompletionMessage/);
assert.match(sitterCompletion, /DemoCompletionMessage/);
assert.match(summary, /onDismiss \?/);
assert.match(summary, /סיום וסגירה/);
assert.match(app, /onDone=\{leaveFeedback\}/);
assert.match(app, /onSkip=\{leaveFeedback\}/);
assert.match(form, /data-testid="demo-feedback-skip"/);
assert.match(form, /useState<Answers>\(EMPTY\)/);
assert.match(form, /clarity: null/);
assert.match(form, /supportsSitter: null/);
assert.match(form, /supportsParent: null/);
assert.doesNotMatch(form, /supabase|localStorage|sessionStorage|fetch\(|lib\/ratings|submit-session-rating/);
assert.match(form, /createApiDemoFeedbackStore/);
assert.match(form, /DEMO_FEEDBACK_SAVE_ERROR/);
assert.match(form, /onClick=\{onSkip\}/);
const client = read("lib/demo/feedback/api-client.ts");
assert.equal((client.match(/fetch\(/g) ?? []).length, 1);
assert.match(client, /fetch\("\/api\/demo\/feedback"/);
assert.match(client, /credentials: "same-origin"/);
assert.doesNotMatch(client, /credentials: "omit"|credentials: "include"/);
assert.doesNotMatch(client, /supabase|localStorage|sessionStorage/);
assert.doesNotMatch(read("lib/demo/feedback/memory-store.ts"), /supabase|fetch\(|localStorage|sessionStorage/);
assert.doesNotMatch(read("lib/demo/feedback/validate.ts"), /supabase|fetch\(/);
const migration = read("supabase/migrations/20261130173000_anonymous_demo_feedback.sql");
assert.equal(migration.includes("user_id"), false);
assert.match(migration, /create table if not exists public\.demo_feedback/);
assert.match(migration, /revoke all on table public\.demo_feedback from anon/);
assert.match(migration, /revoke all on table public\.demo_feedback from authenticated/);
assert.match(migration, /revoke all on table public\.demo_feedback from service_role/);
assert.doesNotMatch(migration, /grant\s+(select|insert|update|delete|all)[^;]*demo_feedback[^;]*to\s+(anon|authenticated)/i);
assert.equal(existsSync(resolve(root, "supabase/migrations/proposed-demo-feedback.sql")), false);

assert.equal(demoFeedbackEntrySource(null), "direct");
assert.equal(demoFeedbackEntrySource("  "), "direct");
assert.equal(demoFeedbackEntrySource("/parent/dashboard"), "app");
assert.equal(demoFeedbackEntrySource("/sitter/shifts"), "app");
assert.equal(demoFeedbackEntrySource("/parents"), "marketing");
assert.equal(demoFeedbackEntrySource("/"), "marketing");

for (const value of [0, 6, 1.5, "5", null]) {
  assert.equal(isDemoStarRating(value), false);
}
assert.equal(isDemoStarRating(1), true);
assert.equal(isDemoStarRating(5), true);

const submissionId = "8d8a5b2e-1c3a-4b7e-8f1a-2b6c9d0e4f11";
const valid = {
  demoRole: "sitter",
  entrySource: "marketing",
  clarityRating: 4,
  simplicityRating: 5,
  supportsSitterRating: true,
  supportsParentRating: false,
  questionnaireVersion: DEMO_QUESTIONNAIRE_VERSION,
  submissionId
};
assert.equal(validateDemoFeedback(valid).ok, true);
assert.equal(validateDemoFeedback({ ...valid, demoRole: "parent" }).ok, true);
assert.equal(validateDemoFeedback({ ...valid, clarityRating: 0 }).ok, false);
assert.equal(validateDemoFeedback({ ...valid, simplicityRating: 6 }).ok, false);
assert.equal(validateDemoFeedback({ ...valid, supportsSitterRating: null }).ok, false);
assert.equal(validateDemoFeedback({ ...valid, supportsParentRating: "כן" }).ok, false);
assert.equal(validateDemoFeedback({ ...valid, email: "a@b.c" }).ok, false);
assert.equal(validateDemoFeedback({ ...valid, userId: "user-1" }).ok, false);
assert.equal(validateDemoFeedback({ demoRole: "sitter" }).ok, false);

async function main() {
const store = createMemoryFeedbackStore();
const first = await store.submit(valid);
assert.deepEqual(first, { ok: true });
assert.equal(store.records()[0]?.demoRole, "sitter");
assert.equal(store.records()[0]?.clarityRating, 4);
assert.equal(Object.prototype.hasOwnProperty.call(store.records()[0] ?? {}, "email"), false);
const duplicate = await store.submit(valid);
assert.deepEqual(duplicate, { ok: true });
assert.equal(store.records().length, 1);
const conflict = await store.submit({ ...valid, clarityRating: 1 });
assert.deepEqual(conflict, { ok: false, reason: "conflict" });
assert.equal(store.records().length, 1);
assert.equal(store.records()[0]?.clarityRating, 4);

const failing = {
  async submit() {
    return { ok: false as const, reason: "unavailable" as const };
  }
};
const failed = await failing.submit();
assert.equal(failed.ok, false);

const cleared = returnToRoleSelection();
assert.equal(cleared.screen, "entry");
assert.equal(cleared.engine, null);

const clock = read("components/demo/use-demo-clock.ts");
assert.match(clock, /clearTimeout/);
assert.match(clock, /if \(!engine\)/);

console.log("interactive demo feedback checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
