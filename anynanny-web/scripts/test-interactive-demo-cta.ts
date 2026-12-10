import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appLandingSignupHref } from "../lib/marketing/app-landing";
import { parentsLandingSignupHref } from "../lib/marketing/parents-landing";
import { STUDENT_JOBS_PRIMARY_CTA, studentSitterSignupHref } from "../lib/marketing/student-jobs";
import { generalSitterSignupHref } from "../lib/marketing/general-acquisition";
import {
  DEMO_APPLICATION_RETURN_CTA,
  DEMO_PARENT_SEARCH_CTA,
  DEMO_SITTER_JOIN_CTA,
  demoCompletionCta,
  demoEntrySource
} from "../lib/demo/shell/completion-cta";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

assert.equal(demoEntrySource("/parents"), "marketing");
assert.equal(demoEntrySource("/babysitter"), "marketing");
assert.equal(demoEntrySource("/"), "marketing");
assert.equal(demoEntrySource("/app"), "marketing");
assert.equal(demoEntrySource("/story"), "marketing");
assert.equal(demoEntrySource("https://evil.example/phish"), "marketing");
assert.equal(demoEntrySource("/interactive-demo?from=/parent/dashboard"), "marketing");
assert.equal(demoEntrySource("/parent/dashboard"), "application");
assert.equal(demoEntrySource("/sitter/shifts"), "application");
assert.equal(demoEntrySource("/login"), "application");
assert.equal(demoEntrySource("/dev/side-drawer"), "application");

const marketingParent = demoCompletionCta({ returnPath: "/parents", role: "parent" });
assert.equal(marketingParent.label, DEMO_PARENT_SEARCH_CTA);
assert.equal(marketingParent.label, "התחילו לחפש בייביסיטרית");
assert.equal(marketingParent.href, parentsLandingSignupHref());
assert.equal(marketingParent.category, "parent_search");
assert.equal(marketingParent.source, "marketing");
assert.match(marketingParent.href, /^https:\/\/app\.anynanny\.org\/?$/);

const marketingSitter = demoCompletionCta({ returnPath: "/babysitter", role: "sitter" });
assert.equal(marketingSitter.label, DEMO_SITTER_JOIN_CTA);
assert.equal(marketingSitter.label, STUDENT_JOBS_PRIMARY_CTA);
assert.equal(marketingSitter.href, appLandingSignupHref("sitter"));
assert.equal(marketingSitter.href, generalSitterSignupHref());
assert.equal(marketingSitter.href, studentSitterSignupHref());
assert.equal(marketingSitter.category, "sitter_join");
assert.match(marketingSitter.href, /^https:\/\/app\.anynanny\.org\/welcome\?/);

const appParent = demoCompletionCta({ returnPath: "/parent/calendar?month=2026-11", role: "parent" });
assert.equal(appParent.label, DEMO_APPLICATION_RETURN_CTA);
assert.equal(appParent.label, "חזרה לאפליקציה");
assert.equal(appParent.href, "/parent/calendar?month=2026-11");
assert.equal(appParent.category, "application_return");

const appSitter = demoCompletionCta({ returnPath: "/sitter/dashboard", role: "sitter" });
assert.equal(appSitter.label, "חזרה לאפליקציה");
assert.equal(appSitter.href, "/sitter/dashboard");

const devDrawer = demoCompletionCta({ returnPath: "/dev/side-drawer", role: "parent" });
assert.equal(devDrawer.href, "/dev/side-drawer");
assert.equal(devDrawer.category, "application_return");

const unsafe = demoCompletionCta({ returnPath: "https://evil.example/phish", role: "parent" });
assert.equal(unsafe.source, "marketing");
assert.equal(unsafe.href, parentsLandingSignupHref());
assert.doesNotMatch(unsafe.href, /evil\.example/);

const stage = read("components/demo/demo-shift-stage.tsx");
const actions = read("components/demo/demo-completion-actions.tsx");
const app = read("components/demo/interactive-demo-app.tsx");
const cta = read("lib/demo/shell/completion-cta.ts");
assert.match(stage, /DemoCompletionActions/);
assert.match(actions, /data-testid="demo-completion-cta"/);
assert.match(actions, /data-testid="demo-open-feedback"/);
assert.match(actions, /<button[\s\S]*data-testid="demo-open-feedback"[\s\S]*<a[\s\S]*data-testid="demo-completion-cta"/);
assert.match(read("components/demo/demo-shell-chrome.tsx") + read("components/demo/demo-control-bar.tsx"), /↩ חזרה לבחירת תפקיד/);
assert.doesNotMatch(stage, /router\.(push|replace)/);
assert.doesNotMatch(app, /useEffect/);
assert.match(app, /apply\(returnToRoleSelection\(\)\)/);
assert.match(app, /onExit=\{\(\) => router\.push\(exitTo\)\}/);
assert.match(app, /completionCta=\{completionCta\}/);
assert.doesNotMatch(`${cta}\n${app}\n${stage}\n${actions}`, /supabase|localStorage|sessionStorage|fetch\(|currentRole|signOut/);
assert.doesNotMatch(`${cta}\n${app}`, /demo_opened|demo_completed|demo_cta_clicked/);

console.log("interactive demo completion CTA checks passed");
