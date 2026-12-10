import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import { config, middleware } from "../middleware";
import { createSupabaseMiddlewareClient } from "../lib/supabase/middleware-client";
import {
  INTERACTIVE_DEMO_REQUEST_HEADER,
  headersForDemoIsolation,
  shouldIsolateInteractiveDemo
} from "../lib/demo/shell-path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const MARKER = "x-middleware-request-x-anynanny-interactive-demo";

function forwardedMarker(headers: Headers): string | null {
  return headers.get(MARKER);
}

assert.equal(INTERACTIVE_DEMO_REQUEST_HEADER, "x-anynanny-interactive-demo");

const forged = new Headers({ [INTERACTIVE_DEMO_REQUEST_HEADER]: "1", host: "127.0.0.1:5190" });
for (const path of ["/", "/parents", "/babysitter", "/parent/dashboard", "/sitter/shifts", "/auth/login", "/unknown", ""]) {
  const headers = headersForDemoIsolation(forged, path);
  assert.equal(headers.get(INTERACTIVE_DEMO_REQUEST_HEADER), null, path);
}
assert.equal(headersForDemoIsolation(forged, null).get(INTERACTIVE_DEMO_REQUEST_HEADER), null);
assert.equal(headersForDemoIsolation(forged, "/interactive-demo").get(INTERACTIVE_DEMO_REQUEST_HEADER), "1");
assert.equal(headersForDemoIsolation(forged, "/interactive-demo/").get(INTERACTIVE_DEMO_REQUEST_HEADER), "1");
assert.equal(headersForDemoIsolation(new Headers(), "/parent/dashboard").get(INTERACTIVE_DEMO_REQUEST_HEADER), null);

assert.equal(shouldIsolateInteractiveDemo("/parent/dashboard", true), false);
assert.equal(shouldIsolateInteractiveDemo("/parents", true), false);
assert.equal(shouldIsolateInteractiveDemo("/auth/login", true), false);
assert.equal(shouldIsolateInteractiveDemo("/interactive-demo", false), true);
assert.equal(shouldIsolateInteractiveDemo("/parent/dashboard", false), false);
assert.equal(shouldIsolateInteractiveDemo(null, true), true);
assert.equal(shouldIsolateInteractiveDemo(null, false), false);
assert.equal(shouldIsolateInteractiveDemo("", true), true);

const matcherPattern = new RegExp(`^${config.matcher[0]}`);
for (const path of ["/parent/dashboard", "/parents", "/interactive-demo", "/auth/login", "/auth/sign-up"]) {
  assert.match(path, matcherPattern, path);
}
for (const path of ["/_next/static/app.js", "/favicon.ico", "/sw.js", "/icon-192.png"]) {
  assert.doesNotMatch(path, matcherPattern, path);
}

async function run(path: string) {
  const request = new NextRequest(new URL(path, "http://127.0.0.1:5190"), {
    headers: { [INTERACTIVE_DEMO_REQUEST_HEADER]: "1" }
  });
  const response = await middleware(request);
  return forwardedMarker(response.headers);
}

async function main() {
  assert.equal(await run("/parent/dashboard"), null);
  assert.equal(await run("/parents"), null);
  assert.equal(await run("/babysitter"), null);
  assert.equal(await run("/auth/login"), null);
  assert.equal(await run("/unknown"), null);
  assert.equal(await run("/api/demo/feedback"), null);
  assert.equal(await run("/interactive-demo"), "1");
  assert.equal(await run("/interactive-demo?from=%2Fparents"), "1");

  const middlewareSource = read("middleware.ts");
  assert.ok(middlewareSource.indexOf('pathname === "/auth"') < middlewareSource.indexOf("supabase.auth.getUser"));
  assert.ok(middlewareSource.indexOf("isInteractiveDemoPath(pathname)") < middlewareSource.indexOf("supabase.auth.getUser"));
  assert.ok(middlewareSource.indexOf('pathname === "/api/demo/feedback"') < middlewareSource.indexOf("supabase.auth.getUser"));
  assert.match(middlewareSource, /hasSupabaseAuthCookie\(req\)/);
  assert.match(read("components/demo/root-production-boundary.tsx"), /shouldIsolateInteractiveDemo\(pathname, serverDemoRequest\)/);
  assert.match(read("components/demo/root-production-boundary.tsx"), /<AuthProvider>/);

  try {
    const authenticated = new NextRequest(new URL("/parent/dashboard", "http://127.0.0.1:5190"), {
      headers: {
        [INTERACTIVE_DEMO_REQUEST_HEADER]: "1",
        cookie: "sb-local-auth-token=fake"
      }
    });
    const { getResponse } = createSupabaseMiddlewareClient(authenticated);
    assert.notEqual(forwardedMarker(getResponse().headers), "1");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    assert.match(message, /NEXT_PUBLIC_SUPABASE_URL/);
  }

  console.log("interactive demo header isolation checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
