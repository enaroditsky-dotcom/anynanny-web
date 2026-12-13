import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ANYNANNY_EVERGREEN_2026,
  MARKETING_CAMPAIGNS,
  MARKETING_CAMPAIGN_APP_STORE_URL,
  MARKETING_CAMPAIGN_PLAY_URL,
  isMarketingCampaignInWindow,
  marketingCampaignAppStoreHref,
  marketingCampaignDismissKey,
  marketingCampaignHotspotPercents,
  marketingCampaignPlayHref,
  marketingCampaignWebAppHref,
  selectActiveMarketingCampaign,
  type MarketingCampaign,
  type MarketingCampaignHotspot
} from "../lib/marketing/marketing-campaign";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const posterPath = "public/marketing/campaigns/anynanny-evergreen/anynanny-evergreen-poster.png";

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function pngSize(relativePath: string): { width: number; height: number } {
  const bytes = readFileSync(resolve(root, relativePath));
  assert.equal(bytes.toString("ascii", 12, 16), "IHDR");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function overlaps(a: MarketingCampaignHotspot, b: MarketingCampaignHotspot): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

const poster = pngSize(posterPath);
const posterBytes = readFileSync(resolve(root, posterPath));
assert.equal(poster.width, 1122);
assert.equal(poster.height, 1402);
assert.equal(posterBytes.length, 1910540);
assert.equal(
  createHash("sha256").update(posterBytes).digest("hex"),
  "5a296ab96740ae50d70b4c3790b4066ea7f59e1ff6cc499f28bb4039dfe51ee0"
);

assert.equal(ANYNANNY_EVERGREEN_2026.id, "anynanny_evergreen_2026");
assert.equal(ANYNANNY_EVERGREEN_2026.enabled, true);
assert.equal(ANYNANNY_EVERGREEN_2026.startDate, null);
assert.equal(ANYNANNY_EVERGREEN_2026.endDate, null);
assert.equal(ANYNANNY_EVERGREEN_2026.posterWidth, poster.width);
assert.equal(ANYNANNY_EVERGREEN_2026.posterHeight, poster.height);
assert.equal(ANYNANNY_EVERGREEN_2026.dialogLabel, "AnyNanny — מציאת בייביסיטר");
assert.equal(ANYNANNY_EVERGREEN_2026.closeLabel, "סגירה והמשך לאתר AnyNanny");
assert.equal(marketingCampaignDismissKey(ANYNANNY_EVERGREEN_2026.id), "anynanny_evergreen_2026_dismissed");
assert.equal(MARKETING_CAMPAIGN_APP_STORE_URL, "https://apps.apple.com/il/app/anynanny/id6813214477");
assert.equal(MARKETING_CAMPAIGN_PLAY_URL, "https://play.google.com/store/apps/details?id=org.anynanny.app");
assert.equal(new URL(MARKETING_CAMPAIGN_PLAY_URL).searchParams.get("id"), "org.anynanny.app");

const now = new Date("2026-12-13T10:47:00+02:00");
assert.equal(selectActiveMarketingCampaign(now), ANYNANNY_EVERGREEN_2026);
assert.equal(selectActiveMarketingCampaign(new Date("2030-06-01T00:00:00Z"))?.id, "anynanny_evergreen_2026");
assert.equal(
  MARKETING_CAMPAIGNS.filter((campaign) => isMarketingCampaignInWindow(campaign, now)).length,
  1
);

const disabled: MarketingCampaign = { ...ANYNANNY_EVERGREEN_2026, enabled: false };
assert.equal(isMarketingCampaignInWindow(disabled, now), false);
assert.equal(selectActiveMarketingCampaign(now, [disabled]), null);

const scheduled: MarketingCampaign = {
  ...ANYNANNY_EVERGREEN_2026,
  id: "scheduled",
  startDate: "2026-12-20T00:00:00+02:00",
  endDate: "2026-12-21T00:00:00+02:00"
};
assert.equal(isMarketingCampaignInWindow(scheduled, new Date("2026-12-19T21:59:00Z")), false);
assert.equal(isMarketingCampaignInWindow(scheduled, new Date("2026-12-19T22:00:00Z")), true);
assert.equal(isMarketingCampaignInWindow(scheduled, new Date("2026-12-20T21:59:00Z")), true);
assert.equal(isMarketingCampaignInWindow(scheduled, new Date("2026-12-20T22:00:00Z")), false);

const second: MarketingCampaign = { ...ANYNANNY_EVERGREEN_2026, id: "second", enabled: true };
assert.equal(selectActiveMarketingCampaign(now, [ANYNANNY_EVERGREEN_2026, second])?.id, "anynanny_evergreen_2026");

const { appStore, play, webApp } = ANYNANNY_EVERGREEN_2026.hotspots;
for (const rect of [appStore, play, webApp]) {
  assert.ok(rect.x >= 0 && rect.y >= 0);
  assert.ok(rect.width > 0 && rect.height > 0);
  assert.ok(rect.x + rect.width <= poster.width);
  assert.ok(rect.y + rect.height <= poster.height);
}
assert.equal(overlaps(appStore, play), false);
assert.equal(overlaps(appStore, webApp), false);
assert.equal(overlaps(play, webApp), false);

const appStoreBox = marketingCampaignHotspotPercents(appStore, poster);
assert.ok(Math.abs(appStoreBox.left - (208 / 1122) * 100) < 0.0001);
assert.ok(Math.abs(appStoreBox.top - (200 / 1402) * 100) < 0.0001);

const utm = "utm_source=ig&utm_medium=cpc&utm_campaign=evergreen&utm_content=poster&utm_term=nanny&code=secret";
const web = new URL(marketingCampaignWebAppHref(utm));
assert.equal(web.origin, "https://app.anynanny.org");
assert.equal(web.pathname, "/");
assert.equal(web.searchParams.get("utm_source"), "ig");
assert.equal(web.searchParams.get("utm_campaign"), "evergreen");
assert.equal(web.searchParams.get("code"), null);
const apple = new URL(marketingCampaignAppStoreHref(utm));
assert.equal(apple.origin, "https://apps.apple.com");
assert.equal(apple.searchParams.get("utm_source"), "ig");
assert.equal(apple.searchParams.get("code"), null);
const playUrl = new URL(marketingCampaignPlayHref(utm));
assert.equal(playUrl.searchParams.get("id"), "org.anynanny.app");
assert.equal(
  playUrl.searchParams.get("referrer"),
  "utm_source=ig&utm_medium=cpc&utm_campaign=evergreen&utm_content=poster&utm_term=nanny"
);
assert.equal(marketingCampaignWebAppHref(""), "https://app.anynanny.org/");
assert.equal(marketingCampaignPlayHref(""), MARKETING_CAMPAIGN_PLAY_URL);

const page = read("app/page.tsx");
const modal = read("components/marketing/marketing-campaign-modal.tsx");
const css = read("components/marketing/marketing-campaign-modal.module.css");
const application = read("components/home/application-home-page.tsx");
assert.match(page, /<MarketingCampaignModal campaignSearch=\{searchFromRecord\(params\)\} \/>/);
assert.match(page, /ConversionHome/);
assert.match(page, /href=\{MARKETING_HOME_CANONICAL\}/);
assert.doesNotMatch(page, /HanukkahLandingTakeover|isHanukkahLandingTakeoverActive|force-dynamic/);
assert.equal(existsSync(resolve(root, "components/marketing/hanukkah-landing-takeover.tsx")), false);
assert.doesNotMatch(application, /MarketingCampaignModal/);
assert.match(modal, /role="dialog"/);
assert.match(modal, /aria-modal="true"/);
assert.match(modal, /aria-label=\{campaign\.dialogLabel\}/);
assert.match(modal, /Escape/);
assert.match(modal, /sessionStorage/);
assert.match(modal, /inert/);
assert.match(modal, /data-hotspot=\{hotspot\}/);
assert.match(modal, /hotspot="app-store"/);
assert.match(modal, /hotspot="google-play"/);
assert.match(modal, /hotspot="web-app"/);
const webCall = modal.slice(modal.lastIndexOf("<CampaignHotspot"), modal.lastIndexOf('hotspot="web-app"'));
assert.match(webCall, /marketingCampaignWebAppHref/);
assert.doesNotMatch(webCall, /external/);
assert.match(modal, /external/);
assert.match(css, /90vw/);
assert.match(css, /90dvh/);
assert.match(css, /backdrop-filter:\s*blur\(4px\)/);
assert.match(css, /translateY\(12px\) scale\(0\.97\)/);
assert.match(css, /prefers-reduced-motion:\s*reduce/);
assert.match(css, /min-width:\s*44px/);
assert.match(css, /min-height:\s*44px/);
assert.doesNotMatch(css, /object-fit:\s*cover/);
assert.doesNotMatch(css, /perspective|rotate[XYZ]?\(/);

console.log("marketing campaign modal: ok");
