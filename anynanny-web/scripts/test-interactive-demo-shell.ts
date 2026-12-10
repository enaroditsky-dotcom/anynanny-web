import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { classifySiteRequest } from "../lib/hosts/site-classifier";
import { isInteractiveDemoPath } from "../lib/demo/shell-path";
import { interactiveDemoEntryHref } from "../lib/demo/shell/entry-link";
import { resolveDemoExitPath } from "../lib/demo/shell/exit-path";
import {
  DEMO_SHIFT_END_MS,
  DEMO_SHIFT_START_MS,
  DEMO_SITTERS
} from "../lib/demo/simulation/fixtures";
import { deriveDemoPhase } from "../lib/demo/simulation/engine";
import { applyPlannedBeat } from "../lib/demo/shell/shift-plan";
import {
  DEMO_STATUS_REQUEST_RECEIVED,
  DEMO_STATUS_REQUEST_SENT,
  DEMO_STATUS_SHIFT_APPROVED,
  bookingStatusLines,
  chooseParentRole,
  chooseSitterRole,
  createInteractiveDemoModel,
  demoResultSitters,
  goToSearch,
  openSitterProfile,
  pauseInteractiveDemo,
  restartInteractiveDemo,
  resumeInteractiveDemo,
  sendBookingRequest,
  submitParentSearch,
  updateSearchForm
} from "../lib/demo/shell/parent-flow";
import {
  defaultIsraelSearchFields,
  demoSearchInputFromIsrael,
  israelLocalToUtcMs,
  simulationClockCaption
} from "../lib/demo/shell/search-clock";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function filesUnder(dir: string): string[] {
  const acc: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) filesUnder(full).forEach((file) => acc.push(file));
    else if (/\.(ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

assert.equal(isInteractiveDemoPath("/interactive-demo"), true);
assert.equal(isInteractiveDemoPath("/interactive-demo/"), true);
assert.equal(isInteractiveDemoPath("/interactive-demo/extra"), true);
assert.equal(isInteractiveDemoPath("/interactive-demo?from=/parents"), true);
assert.equal(isInteractiveDemoPath(null), false);
assert.equal(isInteractiveDemoPath(""), false);
assert.equal(isInteractiveDemoPath("/"), false);
assert.equal(isInteractiveDemoPath("/interactive-demo-extra"), false);
assert.equal(isInteractiveDemoPath("/marketing/demo"), false);
assert.equal(isInteractiveDemoPath("/parent/dashboard"), false);

for (const host of ["www.anynanny.org", "app.anynanny.org"]) {
  const decision = classifySiteRequest({ host, pathname: "/interactive-demo" });
  assert.equal(decision.pathKind, "other", host);
  assert.notEqual(decision.serving.mode, "redirect-to-www", host);
}
const apex = classifySiteRequest({ host: "anynanny.org", pathname: "/interactive-demo" });
assert.equal(apex.serving.mode, "redirect-to-www");
if (apex.serving.mode === "redirect-to-www") {
  assert.match(apex.serving.location, /^https:\/\/www\.anynanny\.org\/interactive-demo$/);
}

const layout = read("app/layout.tsx");
const boundary = read("components/demo/root-production-boundary.tsx");
const page = read("app/interactive-demo/page.tsx");
const middlewareSource = read("middleware.ts");
assert.match(layout, /RootProductionBoundary/);
assert.match(layout, /manifest: "\/manifest\.webmanifest"/);
assert.match(layout, /capable:\s*true/);
assert.doesNotMatch(layout, /site-classifier|classifySiteRequest|DOMAIN_SEPARATION_ENABLED/);
assert.doesNotMatch(layout, /AuthProvider|ServiceWorkerRegister|AppShellGate/);
assert.match(layout, /INTERACTIVE_DEMO_REQUEST_HEADER/);
assert.match(read("lib/demo/shell-path.ts"), /x-anynanny-interactive-demo/);
assert.match(read("lib/supabase/middleware-client.ts"), /x-anynanny-interactive-demo/);
assert.doesNotMatch(read("lib/supabase/middleware-client.ts"), /@\/lib\/demo/);
const demoReturn = boundary.indexOf("if (demo) return children");
const authMount = boundary.indexOf("<AuthProvider>");
assert.ok(demoReturn >= 0 && authMount > demoReturn);
assert.match(boundary, /ServiceWorkerRegister/);
assert.match(boundary, /AppShellGate/);
assert.doesNotMatch(boundary, /ProductPortalGate|PushRuntime|MarketingConsentPrompt|IncomingChatInboxProvider|GlobalCoordinationNotifications/);
assert.doesNotMatch(page, /AuthProvider|createServerClient|redirect\(/);
assert.match(middlewareSource, /isInteractiveDemoPath\(pathname\)/);
assert.ok(middlewareSource.indexOf("isInteractiveDemoPath(pathname)") < middlewareSource.indexOf("supabase.auth.getUser"));
assert.match(middlewareSource, /if \(!hasSupabaseAuthCookie\(req\)\)/);
assert.match(middlewareSource, /supabase\.auth\.getUser\(\)/);
assert.doesNotMatch(middlewareSource, /interactive-demo[\s\S]{0,80}matcher|matcher:[\s\S]*interactive-demo/);

const demoSources = [
  ...filesUnder(resolve(root, "components/demo")),
  ...filesUnder(resolve(root, "app/interactive-demo")),
  ...filesUnder(resolve(root, "lib/demo/shell"))
].map((file) => readFileSync(file, "utf8"));
for (const source of demoSources) {
  assert.equal(/supabase/i.test(source), false);
  assert.equal(/\bfetch\s*\(/.test(source), false);
  assert.equal(/\blocalStorage\b/.test(source), false);
  assert.equal(/\bsessionStorage\b/.test(source), false);
  assert.equal(source.includes("create-booking"), false);
  assert.equal(source.includes("create-shift-request"), false);
  assert.equal(source.includes("ParentDashboardClient"), false);
  assert.equal(source.includes("PublicSitterSearchCardLink"), false);
  assert.equal(source.includes("parent-search-validation"), false);
  assert.equal(source.includes("ParentSearchFiltersBar"), false);
  assert.equal(source.includes("GlobalCoordinationNotifications"), false);
  assert.equal(source.includes("lib/notifications"), false);
  assert.equal(source.includes("lib/push"), false);
}

const card = read("components/sitter/public-sitter-search-card.tsx");
assert.match(card, /parentSitterProfilePath/);
assert.match(card, /\/parent\/sitter\//);
const dashboard = read("components/parent/parent-dashboard-client.tsx");
assert.doesNotMatch(dashboard, /isWaitingForSitterArrival\(activeBooking, nowMs\)/);
assert.match(dashboard, /isWaitingForSitterArrival\(activeBooking\)/);
const parentDashboardPage = read("app/parent/dashboard/page.tsx");
assert.match(parentDashboardPage, /createServerClient/);
assert.match(parentDashboardPage, /protectedScreenGate|redirect\(/);

assert.equal(resolveDemoExitPath(null), "/");
assert.equal(resolveDemoExitPath(""), "/");
assert.equal(resolveDemoExitPath("/parents"), "/parents");
assert.equal(resolveDemoExitPath("/parent/dashboard"), "/parent/dashboard");
assert.equal(resolveDemoExitPath("/babysitter"), "/babysitter");
assert.equal(resolveDemoExitPath("https://evil.example/phish"), "/");
assert.equal(resolveDemoExitPath("//evil.example"), "/");
assert.equal(resolveDemoExitPath("/\\evil.example"), "/");
assert.equal(resolveDemoExitPath("javascript:alert(1)"), "/");
assert.equal(resolveDemoExitPath("/parent/../../etc"), "/");
assert.equal(resolveDemoExitPath("https://www.anynanny.org/parents"), "/");
assert.equal(resolveDemoExitPath("/interactive-demo"), "/");
assert.equal(resolveDemoExitPath("/interactive-demo?from=/parent/dashboard"), "/");
assert.equal(interactiveDemoEntryHref("/parent/dashboard"), "/interactive-demo?from=%2Fparent%2Fdashboard");
assert.equal(interactiveDemoEntryHref("/parents"), "/interactive-demo?from=%2Fparents");
assert.equal(interactiveDemoEntryHref("https://evil.example/phish"), "/interactive-demo?from=%2F");
assert.equal(interactiveDemoEntryHref("/interactive-demo"), "/interactive-demo?from=%2F");

const origin = Date.parse("2026-06-15T06:00:00.000Z");
assert.equal(israelLocalToUtcMs("2026-06-15", "19", "00"), DEMO_SHIFT_START_MS);
assert.equal(israelLocalToUtcMs("2026-06-15", "21", "00"), DEMO_SHIFT_END_MS);
assert.notEqual(israelLocalToUtcMs("2026-06-15", "19", "00"), Date.parse("2026-06-15T19:00:00.000Z"));
const defaults = defaultIsraelSearchFields();
assert.equal(defaults.date, "2026-06-15");
assert.equal(defaults.startHour, "19");
assert.equal(defaults.endHour, "21");
const converted = demoSearchInputFromIsrael(defaults);
assert.ok(converted);
assert.equal(converted?.searchStartHour, "16");
assert.equal(converted?.searchEndHour, "18");
const caption = simulationClockCaption(origin);
assert.match(caption, /2026/);
assert.match(caption, /שעון ישראל/);
assert.doesNotMatch(caption, /היום/);

const writes: string[] = [];
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    setItem(key: string) {
      writes.push(key);
    },
    getItem() {
      return null;
    },
    removeItem() {},
    clear() {},
    key() {
      return null;
    },
    length: 0
  }
});

let model = createInteractiveDemoModel();
assert.equal(model.screen, "entry");
assert.equal(model.engine, null);
const sitterChoice = chooseSitterRole(model);
assert.equal(model.screen, "entry");
assert.equal(model.engine, null);
assert.equal(sitterChoice.screen, "dashboard");
assert.equal(sitterChoice.engine?.scenario, "sitter_active");
assert.equal(sitterChoice.engine?.humanRole, "sitter");
assert.equal(sitterChoice.engine?.booking?.status, "pending");
assert.equal(sitterChoice.engine?.booking?.sitterId, "demo-sitter-01");
model = chooseParentRole(model);
assert.equal(model.screen, "dashboard");
assert.equal(model.engine?.scenario, "parent_active");
assert.equal(model.engine?.humanRole, "parent");
model = goToSearch(model);
const missingCity = submitParentSearch(updateSearchForm(model, { city: "" }));
assert.equal(missingCity.screen, "search");
assert.match(missingCity.formError ?? "", /עיר/);
const past = submitParentSearch(updateSearchForm(model, { date: "2020-01-01", endDate: "2020-01-01" }));
assert.equal(past.screen, "search");
assert.match(past.formError ?? "", /עבר/);
model = submitParentSearch(
  updateSearchForm(model, {
    verifiedOnly: true,
    favoritesOnly: true,
    minRating: "5",
    minExperience: "5",
    maxHourlyRate: "40"
  })
);
assert.equal(model.screen, "results");
assert.equal(demoResultSitters(model.engine).length, 10);
assert.deepEqual(
  demoResultSitters(model.engine).map((sitter) => sitter.id),
  DEMO_SITTERS.map((sitter) => sitter.id)
);
for (const sitter of DEMO_SITTERS) {
  const opened = openSitterProfile(model, sitter.id);
  assert.equal(opened.screen, "profile");
  assert.equal(opened.engine?.selectedSitterId, sitter.id);
}
const profile = openSitterProfile(model, "demo-sitter-07");
const paused = sendBookingRequest(pauseInteractiveDemo(profile));
assert.equal(paused.engine?.clock.paused, true);
assert.equal(paused.engine?.booking?.status, "pending");
assert.equal(paused.engine?.booking?.sitterId, "demo-sitter-07");
assert.deepEqual(bookingStatusLines(paused.engine), [DEMO_STATUS_REQUEST_SENT, DEMO_STATUS_REQUEST_RECEIVED]);
const resumed = resumeInteractiveDemo(paused);
assert.equal(resumed.engine?.clock.paused, false);
assert.equal(resumed.engine?.booking?.status, "pending");
assert.equal(resumed.engine?.scriptQueue[0]?.action.type, "accept_booking");
const resumedBeat = applyPlannedBeat(resumed);
assert.equal(resumedBeat.engine?.booking?.status, "approved");
assert.equal(resumedBeat.engine?.booking?.sitterId, "demo-sitter-07");
assert.equal(deriveDemoPhase(resumedBeat.engine!), "approved");
assert.deepEqual(bookingStatusLines(resumedBeat.engine), [
  DEMO_STATUS_REQUEST_SENT,
  DEMO_STATUS_REQUEST_RECEIVED,
  DEMO_STATUS_SHIFT_APPROVED
]);
const direct = sendBookingRequest(openSitterProfile(model, "demo-sitter-04"));
assert.equal(direct.engine?.booking?.status, "pending");
assert.equal(direct.engine?.scriptQueue[0]?.action.type, "accept_booking");
assert.equal(direct.engine?.booking?.sitterId, "demo-sitter-04");
assert.equal(direct.screen, "dashboard");
const restarted = restartInteractiveDemo(direct);
assert.equal(restarted.screen, "dashboard");
assert.equal(restarted.engine?.booking, null);
assert.equal(restarted.engine?.searchResultIds, null);
assert.equal(restarted.engine?.selectedSitterId, null);
assert.equal(restarted.form.city, "תל אביב-יפו");
assert.ok((restarted.engine?.generation ?? 0) > (direct.engine?.generation ?? 0));
assert.equal(writes.length, 0);
const drawerMenu = read("components/navigation/app-side-drawer-menu.tsx");
const siteNav = read("lib/marketing/site-nav.ts");
const marketingSidebar = read("components/marketing/marketing-sidebar.tsx");
assert.match(drawerMenu, /appDrawerLinks\(resolvedRole, resolvedPath\)/);
assert.match(marketingSidebar, /interactiveDemoEntryHref\(activePath \|\| "\/"\)/);
assert.match(siteNav, /id: "interactive-demo"/);
assert.ok(siteNav.indexOf('id: "interactive-demo"') < siteNav.indexOf('id: "app-entry"'));
assert.match(read("components/demo/interactive-demo-app.tsx"), /DemoGuideBubble/);
assert.match(read("components/demo/demo-guide-bubble.tsx"), /BROADCAST NANNY\.png/);
assert.match(read("components/demo/demo-guide-bubble.tsx"), /z-30/);
assert.doesNotMatch(read("components/demo/demo-guide-bubble.tsx"), /AnynannyMascotPortrait/);
assert.match(read("components/demo/demo-guide-bubble.tsx"), /bg-white/);
assert.doesNotMatch(read("components/demo/demo-guide-bubble.tsx"), /bg-\[#001F3F\]/);
assert.match(read("components/demo/interactive-demo-app.tsx"), /apply\(returnToRoleSelection\(\)\)/);
assert.match(read("components/demo/interactive-demo-app.tsx"), /onExit=\{\(\) => router\.push\(exitTo\)\}/);
assert.doesNotMatch(read("lib/demo/shell/entry-link.ts"), /supabase|localStorage|sessionStorage|\bfetch\s*\(/);
assert.equal(statSync(resolve(root, "components/parent/parent-dashboard-client.tsx")).isFile(), true);

async function assertMiddlewareSkipsDemo(): Promise<void> {
  const network: string[] = [];
  const logs: string[] = [];
  const originalFetch = globalThis.fetch;
  const originalInfo = console.info;
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    network.push(url);
    return new Response(JSON.stringify({ error: "blocked" }), {
      status: 401,
      headers: { "content-type": "application/json" }
    });
  };
  console.info = (...args: unknown[]) => {
    logs.push(args.map((part) => String(part)).join(" "));
  };
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "public-anon-test-key";
  try {
    const [{ middleware, config }, { NextRequest }] = await Promise.all([
      import("../middleware"),
      import("next/server")
    ]);
    function make(url: string, host: string, cookie?: string) {
      const headers = new Headers({ host });
      if (cookie) headers.set("cookie", cookie);
      return new NextRequest(url, { headers });
    }
    function saw(step: string): boolean {
      return logs.some((line) => line.includes(step));
    }
    const cookie = "sb-project-auth-token=header.payload.signature";
    const demo = await middleware(make("https://www.anynanny.org/interactive-demo", "www.anynanny.org", cookie));
    assert.equal(demo.status, 200);
    const appDemo = await middleware(make("https://app.anynanny.org/interactive-demo", "app.anynanny.org", cookie));
    assert.equal(appDemo.status, 200);
    const localDemo = await middleware(make("http://127.0.0.1:5190/interactive-demo", "127.0.0.1:5190", cookie));
    assert.equal(localDemo.status, 200);
    assert.equal(saw("next-interactive-demo"), true);
    assert.equal(saw("before-getUser"), false);
    assert.deepEqual(network, []);
    logs.length = 0;
    const apexDemo = await middleware(make("https://anynanny.org/interactive-demo", "anynanny.org", cookie));
    assert.equal(apexDemo.status, 308);
    assert.match(apexDemo.headers.get("location") ?? "", /https:\/\/www\.anynanny\.org\/interactive-demo/);
    assert.equal(saw("before-getUser"), false);
    assert.deepEqual(network, []);
    logs.length = 0;
    await middleware(make("https://app.anynanny.org/parent/dashboard", "app.anynanny.org", cookie));
    assert.equal(saw("before-getUser"), true);
    logs.length = 0;
    await middleware(make("https://www.anynanny.org/marketing/demo", "www.anynanny.org", cookie));
    assert.equal(saw("before-getUser"), true);
    logs.length = 0;
    await middleware(make("https://app.anynanny.org/parent/dashboard", "app.anynanny.org"));
    assert.equal(saw("before-getUser"), false);
    assert.equal(saw("next-anonymous"), true);
    assert.doesNotMatch(config.matcher.join("\n"), /interactive-demo/);
  } finally {
    globalThis.fetch = originalFetch;
    console.info = originalInfo;
  }
}

assertMiddlewareSkipsDemo()
  .then(() => {
    console.log("interactive demo shell checks passed");
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
