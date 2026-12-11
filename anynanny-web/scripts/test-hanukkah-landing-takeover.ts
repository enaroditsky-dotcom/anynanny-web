import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  HANUKKAH_LANDING_APP_STORE_URL,
  HANUKKAH_LANDING_APP_URL,
  HANUKKAH_LANDING_CAMPAIGN_ID,
  HANUKKAH_LANDING_CLOSE_LABEL,
  HANUKKAH_LANDING_DURATION_MS,
  HANUKKAH_LANDING_ENDS_AT,
  HANUKKAH_LANDING_HOTSPOTS,
  HANUKKAH_LANDING_MOBILE_HOTSPOTS,
  HANUKKAH_LANDING_MOBILE_POSTER_BYTES,
  HANUKKAH_LANDING_MOBILE_POSTER_HEIGHT,
  HANUKKAH_LANDING_MOBILE_POSTER_SHA256,
  HANUKKAH_LANDING_MOBILE_POSTER_SRC,
  HANUKKAH_LANDING_MOBILE_POSTER_WIDTH,
  HANUKKAH_LANDING_PLAY_URL,
  HANUKKAH_LANDING_POSTER_BYTES,
  HANUKKAH_LANDING_POSTER_HEIGHT,
  HANUKKAH_LANDING_POSTER_SHA256,
  HANUKKAH_LANDING_POSTER_SRC,
  HANUKKAH_LANDING_POSTER_WIDTH,
  HANUKKAH_LANDING_STARTS_AT,
  HANUKKAH_LANDING_TIME_ZONE,
  hanukkahLandingEventName,
  hanukkahLandingPhase,
  isHanukkahLandingTakeoverActive,
  recordHanukkahLandingEvent
} from "../lib/marketing/hanukkah-landing-takeover";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const posterPath = HANUKKAH_LANDING_POSTER_SRC.replace(/^\//, "");
const poster = readFileSync(resolve(root, "public", posterPath));
assert.equal(poster.subarray(12, 16).toString("ascii"), "IHDR");
assert.equal(poster.readUInt32BE(16), HANUKKAH_LANDING_POSTER_WIDTH);
assert.equal(poster.readUInt32BE(20), HANUKKAH_LANDING_POSTER_HEIGHT);
assert.equal(poster.length, HANUKKAH_LANDING_POSTER_BYTES);
assert.equal(createHash("sha256").update(poster).digest("hex"), HANUKKAH_LANDING_POSTER_SHA256);

const mobilePosterPath = HANUKKAH_LANDING_MOBILE_POSTER_SRC.replace(/^\//, "");
const mobilePoster = readFileSync(resolve(root, "public", mobilePosterPath));
assert.equal(mobilePoster.subarray(12, 16).toString("ascii"), "IHDR");
assert.equal(mobilePoster.readUInt32BE(16), HANUKKAH_LANDING_MOBILE_POSTER_WIDTH);
assert.equal(mobilePoster.readUInt32BE(20), HANUKKAH_LANDING_MOBILE_POSTER_HEIGHT);
assert.equal(mobilePoster.length, HANUKKAH_LANDING_MOBILE_POSTER_BYTES);
assert.equal(createHash("sha256").update(mobilePoster).digest("hex"), HANUKKAH_LANDING_MOBILE_POSTER_SHA256);
assert.equal(HANUKKAH_LANDING_MOBILE_POSTER_WIDTH, 941);
assert.equal(HANUKKAH_LANDING_MOBILE_POSTER_HEIGHT, 1672);

assert.equal(HANUKKAH_LANDING_CAMPAIGN_ID, "hanukkah_landing_2026");
assert.equal(HANUKKAH_LANDING_TIME_ZONE, "Asia/Jerusalem");
assert.equal(HANUKKAH_LANDING_STARTS_AT, "2026-12-11T12:00:00+02:00");
assert.equal(HANUKKAH_LANDING_ENDS_AT, "2026-12-13T12:00:00+02:00");
assert.equal(Date.parse(HANUKKAH_LANDING_ENDS_AT) - Date.parse(HANUKKAH_LANDING_STARTS_AT), HANUKKAH_LANDING_DURATION_MS);
assert.equal(HANUKKAH_LANDING_DURATION_MS, 48 * 60 * 60 * 1000);

const start = Date.parse(HANUKKAH_LANDING_STARTS_AT);
const end = Date.parse(HANUKKAH_LANDING_ENDS_AT);
assert.equal(hanukkahLandingPhase(new Date(start - 1)), "before");
assert.equal(isHanukkahLandingTakeoverActive(new Date(start - 1)), false);
assert.equal(hanukkahLandingPhase(new Date(start)), "active");
assert.equal(isHanukkahLandingTakeoverActive(new Date(start)), true);
assert.equal(hanukkahLandingPhase(new Date(start + 60 * 60 * 1000)), "active");
assert.equal(hanukkahLandingPhase(new Date(end - 1)), "active");
assert.equal(isHanukkahLandingTakeoverActive(new Date(end - 1)), true);
assert.equal(hanukkahLandingPhase(new Date(end)), "after");
assert.equal(isHanukkahLandingTakeoverActive(new Date(end)), false);
assert.equal(hanukkahLandingPhase(new Date(end + 60 * 1000)), "after");

assert.equal(HANUKKAH_LANDING_APP_URL, "https://app.anynanny.org/");
assert.equal(HANUKKAH_LANDING_APP_STORE_URL, "https://apps.apple.com/il/app/anynanny/id6813214477");
assert.equal(HANUKKAH_LANDING_PLAY_URL, "https://play.google.com/store/apps/details?id=org.anynanny.app");
assert.equal(new URL(HANUKKAH_LANDING_PLAY_URL).searchParams.get("id"), "org.anynanny.app");
assert.equal(HANUKKAH_LANDING_CLOSE_LABEL, "סגירת הפוסטר וחזרה לאתר");

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

const boxes = Object.values(HANUKKAH_LANDING_HOTSPOTS);
for (const box of boxes) {
  assert.ok(box.x >= 0 && box.y >= 0);
  assert.ok(box.x + box.width <= HANUKKAH_LANDING_POSTER_WIDTH);
  assert.ok(box.y + box.height <= HANUKKAH_LANDING_POSTER_HEIGHT);
}
assert.equal(overlaps(HANUKKAH_LANDING_HOTSPOTS.webapp, HANUKKAH_LANDING_HOTSPOTS.appStore), false);
assert.equal(overlaps(HANUKKAH_LANDING_HOTSPOTS.webapp, HANUKKAH_LANDING_HOTSPOTS.play), false);
assert.equal(overlaps(HANUKKAH_LANDING_HOTSPOTS.appStore, HANUKKAH_LANDING_HOTSPOTS.play), false);

const mobileBoxes = Object.values(HANUKKAH_LANDING_MOBILE_HOTSPOTS);
for (const box of mobileBoxes) {
  assert.ok(box.x >= 0 && box.y >= 0);
  assert.ok(box.x + box.width <= HANUKKAH_LANDING_MOBILE_POSTER_WIDTH);
  assert.ok(box.y + box.height <= HANUKKAH_LANDING_MOBILE_POSTER_HEIGHT);
}
assert.equal(overlaps(HANUKKAH_LANDING_MOBILE_HOTSPOTS.webapp, HANUKKAH_LANDING_MOBILE_HOTSPOTS.appStore), false);
assert.equal(overlaps(HANUKKAH_LANDING_MOBILE_HOTSPOTS.webapp, HANUKKAH_LANDING_MOBILE_HOTSPOTS.play), false);
assert.equal(overlaps(HANUKKAH_LANDING_MOBILE_HOTSPOTS.appStore, HANUKKAH_LANDING_MOBILE_HOTSPOTS.play), false);

const events: object[] = [];
const gtag: string[] = [];
recordHanukkahLandingEvent("poster_displayed", {
  dataLayer: events,
  gtag: (_command, name) => {
    gtag.push(name);
  }
});
recordHanukkahLandingEvent("close", { dataLayer: events });
recordHanukkahLandingEvent("app_cta", { dataLayer: events });
recordHanukkahLandingEvent("app_store", { dataLayer: events });
recordHanukkahLandingEvent("google_play", { dataLayer: events });
assert.deepEqual(
  events.map((entry) => (entry as { event: string }).event),
  [
    "hanukkah_landing_2026_poster_displayed",
    "hanukkah_landing_2026_close",
    "hanukkah_landing_2026_app_cta",
    "hanukkah_landing_2026_app_store",
    "hanukkah_landing_2026_google_play"
  ]
);
assert.deepEqual(gtag, ["hanukkah_landing_2026_poster_displayed"]);
assert.equal(hanukkahLandingEventName("app_cta"), "hanukkah_landing_2026_app_cta");
recordHanukkahLandingEvent("close");

const page = read("app/page.tsx");
const takeover = read("components/marketing/hanukkah-landing-takeover.tsx");
const css = read("components/marketing/hanukkah-landing-takeover.module.css");
const application = read("components/home/application-home-page.tsx");
const middleware = read("middleware.ts");
const classifier = read("lib/hosts/site-classifier.ts");

assert.match(page, /force-dynamic/);
assert.match(page, /isHanukkahLandingTakeoverActive\(now\)/);
assert.match(page, /id="marketing-home"/);
assert.match(page, /href=\{MARKETING_HOME_CANONICAL\}/);
assert.match(page, /buildMarketingHomeStructuredData/);
assert.match(page, /ConversionHome/);
assert.match(page, /ApplicationHomePage/);
assert.match(page, /if \(!marketingRootActive\(\)\) return <ApplicationHomePage \/>/);
assert.doesNotMatch(page, /MarketingHomePage/);
assert.match(takeover, /HANUKKAH_LANDING_CLOSE_LABEL/);
assert.match(takeover, /sessionStorage/);
assert.match(takeover, /HANUKKAH_LANDING_APP_URL/);
assert.match(takeover, /HANUKKAH_LANDING_APP_STORE_URL/);
assert.match(takeover, /HANUKKAH_LANDING_PLAY_URL/);
assert.match(takeover, /HANUKKAH_LANDING_MOBILE_POSTER_SRC/);
assert.match(takeover, /HANUKKAH_LANDING_POSTER_SRC/);
assert.match(takeover, /HANUKKAH_LANDING_MOBILE_HOTSPOTS/);
assert.match(takeover, /data-poster="mobile"/);
assert.match(takeover, /data-poster="desktop"/);
for (const anchor of takeover.split("<a").slice(1)) {
  const opening = anchor.slice(0, anchor.indexOf("/>"));
  if (opening.includes("HANUKKAH_LANDING_APP_URL")) {
    assert.doesNotMatch(opening, /target="_blank"/);
  }
  if (opening.includes("HANUKKAH_LANDING_APP_STORE_URL") || opening.includes("HANUKKAH_LANDING_PLAY_URL")) {
    assert.match(opening, /target="_blank"/);
  }
}
assert.match(takeover, /createPortal/);
assert.match(takeover, /document\.body/);
assert.match(css, /justify-content:\s*flex-start/);
assert.doesNotMatch(css, /safe center/);
assert.doesNotMatch(css, /object-fit:\s*cover/);
assert.doesNotMatch(css, /width:\s*min\(100%,\s*52rem\)/);
assert.match(css, /width:\s*100%/);
assert.match(css, /calc\(100dvh \* 1350 \/ 1165\)/);
assert.match(css, /aspect-ratio:\s*941\s*\/\s*1672/);
assert.match(css, /aspect-ratio:\s*1350\s*\/\s*1165/);
assert.match(css, /\.posterDesktop\s*\{[^}]*display:\s*none/);
assert.match(css, /\.posterMobile\s*\{[^}]*display:\s*none/);
assert.match(css, /overflow-x:\s*hidden/);
assert.match(css, /min-width:\s*44px/);
assert.match(css, /min-height:\s*44px/);
assert.match(css, /:focus-visible/);
assert.doesNotMatch(application, /HanukkahLandingTakeover|hanukkah-landing-takeover/);
assert.doesNotMatch(middleware, /HanukkahLandingTakeover|hanukkah-landing-takeover/);
assert.doesNotMatch(classifier, /HanukkahLandingTakeover|hanukkah-landing-takeover/);
assert.doesNotMatch(`${page}\n${takeover}`, /@vercel\/analytics|MarketingAnalytics/);
