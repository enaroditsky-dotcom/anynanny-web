import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPublicSitemap } from "../lib/seo/public-sitemap";
import {
  HANUKKAH_APP_STORE_LABEL,
  HANUKKAH_APP_STORE_URL,
  HANUKKAH_BENEFITS,
  HANUKKAH_CANONICAL,
  HANUKKAH_DESCRIPTION,
  HANUKKAH_FLAMES,
  HANUKKAH_H1,
  HANUKKAH_HOTSPOTS,
  HANUKKAH_OG_DESCRIPTION,
  HANUKKAH_OG_IMAGE_HEIGHT,
  HANUKKAH_OG_IMAGE_URL,
  HANUKKAH_OG_IMAGE_WIDTH,
  HANUKKAH_OG_TITLE,
  HANUKKAH_PATH,
  HANUKKAH_PLAY_LABEL,
  HANUKKAH_PLAY_URL,
  HANUKKAH_POSTER_HEIGHT,
  HANUKKAH_POSTER_WIDTH,
  HANUKKAH_SLOGAN,
  HANUKKAH_TITLE,
  HANUKKAH_WEB_APP_LABEL,
  HANUKKAH_WEB_APP_URL,
  HANUKKAH_WEB_APP_VISIBLE,
  hanukkahHotspotPercents,
  hanukkahWebAppHref,
  utmSearchFromRecord
} from "../lib/marketing/hanukkah";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function pngSize(relativePath: string): { width: number; height: number } {
  const bytes = readFileSync(resolve(root, relativePath));
  assert.equal(bytes.toString("ascii", 12, 16), "IHDR");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

assert.equal(existsSync(resolve(root, "app/hanukkah/page.tsx")), true);

const page = read("app/hanukkah/page.tsx");
const landing = read("components/marketing/hanukkah-landing.tsx");
const shell = read("components/app-shell-gate.tsx");
const servedSitemap = read("app/sitemap.ts");

assert.equal(HANUKKAH_PATH, "/hanukkah");
assert.equal(HANUKKAH_CANONICAL, "https://www.anynanny.org/hanukkah");
assert.equal(HANUKKAH_TITLE, "חיפוש בייביסיטר בחנוכה ובכל ימות השנה | AnyNanny");
assert.equal(
  HANUKKAH_DESCRIPTION,
  "מחפשים בייביסיטר? חפשו לפי עיר, תאריך וזמינות, צפו בפרופילים, דירוגים ופרופילים עם זהות מאומתת וצרו קשר ישיר ללא מנוי וללא תשלום עבור החיפוש והקשר."
);
assert.equal(HANUKKAH_OG_TITLE, "חג חנוכה שמח! פשוט למצוא אור בחיים | AnyNanny");
assert.equal(HANUKKAH_OG_DESCRIPTION, "מחפשים בייביסיטר בחנוכה? חפשו לפי עיר, תאריך וזמינות עם AnyNanny.");
assert.equal(HANUKKAH_H1, "חיפוש בייביסיטר בחנוכה ובכל ימות השנה");
assert.equal(HANUKKAH_SLOGAN, "פשוט למצוא אור בחיים");
assert.equal(HANUKKAH_WEB_APP_VISIBLE, "היכנסו לאפליקציה");
assert.equal(HANUKKAH_WEB_APP_LABEL, "כניסה לאפליקציית AnyNanny");
assert.equal(HANUKKAH_APP_STORE_LABEL, "הורדת AnyNanny מ-App Store");
assert.equal(HANUKKAH_PLAY_LABEL, "הורדת AnyNanny מ-Google Play");
assert.equal(HANUKKAH_WEB_APP_URL, "https://app.anynanny.org");
assert.equal(HANUKKAH_APP_STORE_URL, "https://apps.apple.com/il/app/anynanny/id6813214477");
assert.equal(HANUKKAH_PLAY_URL, "https://play.google.com/store/apps/details?id=org.anynanny.app");
assert.equal(new URL(HANUKKAH_APP_STORE_URL).search, "");
assert.equal(new URL(HANUKKAH_PLAY_URL).searchParams.get("id"), "org.anynanny.app");
assert.equal(new URL(HANUKKAH_APP_STORE_URL).searchParams.get("utm_source"), null);
assert.equal(new URL(HANUKKAH_PLAY_URL).searchParams.get("utm_source"), null);

assert.match(page, /title: HANUKKAH_TITLE/);
assert.match(page, /description: HANUKKAH_DESCRIPTION/);
assert.match(page, /canonical: HANUKKAH_CANONICAL/);
assert.match(page, /index:\s*true/);
assert.match(page, /follow:\s*true/);
assert.doesNotMatch(page, /noindex/);
assert.doesNotMatch(landing, /noindex/);
assert.match(page, /HANUKKAH_OG_TITLE/);
assert.match(page, /HANUKKAH_OG_IMAGE_URL/);
assert.match(page, /locale: "he_IL"/);
assert.match(page, /card: "summary_large_image"/);
assert.match(page, /"@type": "WebPage"/);
assert.doesNotMatch(page, /"@type": "Review"|aggregateRating|FAQPage/);
assert.match(page, /hanukkahWebAppHref/);
assert.match(landing, /data-cta="hanukkah_webapp_click"/);
assert.match(landing, /data-cta="hanukkah_appstore_click"/);
assert.match(landing, /data-cta="hanukkah_googleplay_click"/);
assert.match(landing, /aria-label=\{HANUKKAH_WEB_APP_LABEL\}/);
assert.match(landing, /aria-label=\{HANUKKAH_APP_STORE_LABEL\}/);
assert.match(landing, /aria-label=\{HANUKKAH_PLAY_LABEL\}/);
assert.match(landing, /target="_blank"/);
assert.match(landing, /rel="noopener noreferrer"/);
assert.match(landing, /href=\{webAppHref\}/);
assert.match(landing, /href=\{HANUKKAH_APP_STORE_URL\}/);
assert.match(landing, /href=\{HANUKKAH_PLAY_URL\}/);
assert.doesNotMatch(landing, /<h1|<h2|data-cta-placement="below"|primaryCta|storeCta/);
assert.equal(landing.match(/data-cta="/g)?.length, 3);
assert.equal(HANUKKAH_FLAMES.length, 9);
assert.equal(HANUKKAH_FLAMES.filter((flame) => flame.id === "shamash").length, 1);
assert.match(landing, /HANUKKAH_FLAMES\.map/);
assert.match(landing, /aria-hidden="true"/);
const flameCss = read("components/marketing/hanukkah-landing.module.css");
assert.match(flameCss, /pointer-events:\s*none/);
assert.match(flameCss, /prefers-reduced-motion:\s*reduce/);
assert.match(flameCss, /\.flames\s*\{[^}]*display:\s*none/s);
for (const flame of HANUKKAH_FLAMES) {
  assert.ok(flame.x >= 0 && flame.y >= 0);
  assert.ok(flame.x + flame.width <= HANUKKAH_POSTER_WIDTH);
  assert.ok(flame.y + flame.height <= HANUKKAH_POSTER_HEIGHT);
  assert.ok(flame.duration >= 0.7 && flame.duration <= 2.5);
}
const durations = new Set(HANUKKAH_FLAMES.map((flame) => flame.duration));
assert.equal(durations.size, HANUKKAH_FLAMES.length);
assert.match(shell, /"\/hanukkah"/);
assert.match(servedSitemap, /buildPublicSitemap/);
assert.match(read("lib/seo/public-sitemap.ts"), /path: "\/hanukkah"/);

assert.equal(
  buildPublicSitemap().some((entry) => entry.url === "https://www.anynanny.org/hanukkah"),
  true
);

assert.deepEqual(
  HANUKKAH_BENEFITS.map((benefit) => [benefit.title, benefit.body]),
  [
    ["חיפוש פשוט ומהיר", "לפי עיר, תאריך וזמינות."],
    ["פרופילים מפורטים", "ניסיון, מידע, דירוגים וחוות דעת."],
    ["פרופילים עם זהות מאומתת", "סימון ברור למשתמשים שהשלימו אימות זהות."],
    ["ללא מנוי וללא תשלום", "עבור החיפוש והקשר."],
    ["יצירת קשר ישיר", "בלי מתווכים מיותרים."]
  ]
);

for (const rect of Object.values(HANUKKAH_HOTSPOTS)) {
  const box = hanukkahHotspotPercents(rect);
  assert.equal(box.left, (rect.x / HANUKKAH_POSTER_WIDTH) * 100);
  assert.equal(box.top, (rect.y / HANUKKAH_POSTER_HEIGHT) * 100);
  assert.equal(box.width, (rect.width / HANUKKAH_POSTER_WIDTH) * 100);
  assert.equal(box.height, (rect.height / HANUKKAH_POSTER_HEIGHT) * 100);
}

const green = HANUKKAH_HOTSPOTS.webapp;
const appStore = HANUKKAH_HOTSPOTS.appStore;
const play = HANUKKAH_HOTSPOTS.play;
assert.ok(green.y + green.height <= appStore.y);
assert.ok(green.y + green.height <= play.y);
assert.ok(appStore.x + appStore.width <= play.x);

assert.equal(hanukkahWebAppHref(), HANUKKAH_WEB_APP_URL);
const campaign = hanukkahWebAppHref(
  "utm_source=facebook&utm_medium=paid_social&utm_campaign=hanukkah_2026&code=secret&type=recovery"
);
const campaignUrl = new URL(campaign);
assert.equal(campaignUrl.origin, "https://app.anynanny.org");
assert.equal(campaignUrl.pathname, "/");
assert.equal(campaignUrl.searchParams.get("utm_source"), "facebook");
assert.equal(campaignUrl.searchParams.get("utm_medium"), "paid_social");
assert.equal(campaignUrl.searchParams.get("utm_campaign"), "hanukkah_2026");
assert.equal(campaignUrl.searchParams.get("code"), null);
assert.equal(campaignUrl.searchParams.get("type"), null);
assert.equal(campaignUrl.searchParams.get("utm_content"), null);

const fromRecord = hanukkahWebAppHref(
  utmSearchFromRecord({
    utm_source: "instagram",
    utm_medium: "story",
    utm_term: ["babysitter", "ignored"],
    token: "secret"
  })
);
const recordUrl = new URL(fromRecord);
assert.equal(recordUrl.searchParams.get("utm_source"), "instagram");
assert.equal(recordUrl.searchParams.get("utm_medium"), "story");
assert.equal(recordUrl.searchParams.get("utm_term"), "babysitter");
assert.equal(recordUrl.searchParams.get("token"), null);

const posterRelative = "public/SEO pages/חג חנוכה שמח עם סביבון מוזהב.png";
const poster = pngSize(posterRelative);
assert.equal(poster.width, HANUKKAH_POSTER_WIDTH);
assert.equal(poster.height, HANUKKAH_POSTER_HEIGHT);
const posterHash = createHash("sha256").update(readFileSync(resolve(root, posterRelative))).digest("hex");
assert.equal(posterHash, "fe8379753c4470407bed89af6ad29d7d28b6f3d7ad5c9764539fed042d083ee0");

const sourcePoster =
  "C:\\Users\\enaro\\OneDrive\\שולחן העבודה\\AnyNanny_App\\anynanny-web\\public\\SEO pages\\חג חנוכה שמח עם סביבון מוזהב.png";
if (existsSync(sourcePoster)) {
  const sourceHash = createHash("sha256").update(readFileSync(sourcePoster)).digest("hex");
  assert.equal(sourceHash, posterHash);
}

const og = pngSize("public/SEO pages/hanukkah-og.png");
assert.equal(og.width, HANUKKAH_OG_IMAGE_WIDTH);
assert.equal(og.height, HANUKKAH_OG_IMAGE_HEIGHT);
assert.equal(HANUKKAH_OG_IMAGE_URL, "https://www.anynanny.org/SEO%20pages/hanukkah-og.png");

console.log("hanukkah landing checks passed");
