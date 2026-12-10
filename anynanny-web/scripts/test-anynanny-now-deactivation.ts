import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ANYNANNY_NOW_USER_FACING_ENABLED } from "../lib/broadcast/now-user-facing";
import { PARENT_TOUR_COPY } from "../lib/product-tour/constants";
import { PARENT_TOUR_STEPS } from "../lib/product-tour/parent-steps";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

assert.equal(ANYNANNY_NOW_USER_FACING_ENABLED, false);

const setupRoute = read("app/parent/broadcast/page.tsx");
const radarRoute = read("app/parent/search/broadcast-radar/page.tsx");
const setupScreen = read("app/parent/broadcast/anynanny-now-setup-screen.tsx");
const radarScreen = read("app/parent/search/broadcast-radar/anynanny-now-radar-screen.tsx");
const dock = read("components/parent/parent-active-now-dock.tsx");
const host = read("components/sitter/SitterBroadcastAlertHost.tsx");
const bottomNav = read("components/bottom-nav.tsx");
const header = read("components/app-shell-header.tsx");
const marketing = read("lib/marketing/copy.ts");
const banner = read("components/push/push-permission-banner.tsx");
const migration = read("supabase/migrations/20261209140000_deactivate_anynanny_now_user_facing.sql");

assert.match(read("middleware.ts"), /redirect-now-deactivated/);
assert.match(read("middleware.ts"), /pathname === "\/parent\/broadcast"/);
assert.match(read("middleware.ts"), /pathname === "\/parent\/search\/broadcast-radar"/);
assert.match(setupRoute, /redirect\("\/parent\/dashboard"\)/);
assert.match(radarRoute, /redirect\("\/parent\/dashboard"\)/);
assert.doesNotMatch(setupRoute, /from\("broadcast_alerts"\)|handleStartBroadcast/);
assert.doesNotMatch(radarRoute, /from\("broadcast_alerts"\)|createBooking/);
assert.match(setupScreen, /from\("broadcast_alerts"\)/);
assert.match(radarScreen, /createBooking/);

assert.match(dock, /if \(!anynannyNowUserFacingEnabled\(\)\) return null/);
assert.match(dock, /function ParentActiveNowDockLive/);
assert.match(host, /!anynannyNowUserFacingEnabled\(\)/);
assert.match(host, /<SitterBroadcastAlertModal /);

assert.equal(
  PARENT_TOUR_STEPS.some((step) => step.id === "anynanny-now" || step.id === "anynanny-now-explain"),
  false
);
assert.doesNotMatch(PARENT_TOUR_COPY.inviteBody, /NOW/);
assert.doesNotMatch(PARENT_TOUR_COPY.completionBody, /NOW/);
assert.doesNotMatch(read("components/product-tour/parent-tour-modals.tsx"), /onNow/);
assert.doesNotMatch(read("components/product-tour/parent-tour-provider.tsx"), /PARENT_TOUR_NOW_PATH/);

assert.match(bottomNav, /aria-label="בית"/);
assert.match(bottomNav, /src="\/home-button\.png"/);
assert.doesNotMatch(header, /aria-label="בית"/);
assert.doesNotMatch(marketing, /AnyNanny Now/);
assert.doesNotMatch(banner, /AnyNanny Now/);

assert.match(migration, /set status = 'cancelled'/);
assert.match(migration, /where status in \('active', 'paused'\)/);
assert.match(migration, /broadcast_alerts_reject_while_now_deactivated/);
assert.match(migration, /broadcast_responses_reject_while_now_deactivated/);
assert.doesNotMatch(migration, /delete from/i);
assert.doesNotMatch(migration, /bookings/);
assert.doesNotMatch(migration, /drop table/i);
assert.match(read("lib/push/payload.ts"), /broadcast_alert: "AnyNanny Now חדש באזור שלך"/);

console.log("anynanny now deactivation checks passed");
