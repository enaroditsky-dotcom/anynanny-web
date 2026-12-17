import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sitemap from "../app/sitemap";
import { APP_LANDING_APP_STORE_URL, APP_LANDING_GOOGLE_PLAY_URL } from "../lib/marketing/app-landing";
import { contentPageByPath } from "../lib/marketing/content-pages";
import {
  PARENTS_LANDING_ANNY_SRC,
  PARENTS_LANDING_APP_STORE_URL,
  PARENTS_LANDING_CANONICAL,
  PARENTS_LANDING_CTA,
  PARENTS_LANDING_DESCRIPTION,
  PARENTS_LANDING_GOOGLE_PLAY_URL,
  PARENTS_LANDING_H1,
  PARENTS_LANDING_HERO_ALT,
  PARENTS_LANDING_HERO_SRC,
  PARENTS_LANDING_IOS_INSTALL_NOTE,
  PARENTS_LANDING_OG_DESCRIPTION,
  PARENTS_LANDING_OG_PATH,
  PARENTS_LANDING_OG_TITLE,
  PARENTS_LANDING_OG_URL,
  PARENTS_LANDING_PATH,
  PARENTS_LANDING_TITLE,
  PARENTS_LANDING_WORDMARK_SRC,
  buildParentsLandingStructuredData,
  parentsLandingSignupHref,
  parentsWebAppFallbackHref
} from "../lib/marketing/parents-landing";
import { buildPublicSitemap } from "../lib/seo/public-sitemap";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

assert.equal(existsSync(resolve(root, "app/parents/page.tsx")), true);
assert.equal(PARENTS_LANDING_PATH, "/parents");
assert.equal(PARENTS_LANDING_CANONICAL, "https://www.anynanny.org/parents");
const parentsContent = contentPageByPath("/parents");
assert.ok(parentsContent);
assert.equal(PARENTS_LANDING_H1, "להורים — מה היתרון בלמצוא בייביסיטר ב־AnyNanny?");
assert.equal(PARENTS_LANDING_H1, parentsContent.h1);
assert.equal(PARENTS_LANDING_TITLE, parentsContent.seoTitle);
assert.equal(PARENTS_LANDING_DESCRIPTION, parentsContent.description);
assert.equal(PARENTS_LANDING_OG_TITLE, parentsContent.seoTitle);
assert.equal(PARENTS_LANDING_OG_DESCRIPTION, parentsContent.description);
assert.doesNotMatch(parentsContent.description, /תמיד יש בייביסיטריות זמינות/);
assert.equal(PARENTS_LANDING_HERO_SRC, "/SEO pages/parents rest time.png");
assert.equal(PARENTS_LANDING_HERO_ALT, "AnyNanny - הורים מוצאים בייביסיטר ומתפנים לזמן זוגי");
assert.equal(PARENTS_LANDING_WORDMARK_SRC, "/brand/anynanny-official-wordmark.png");
assert.equal(PARENTS_LANDING_ANNY_SRC, "/anynanny-clean-transparent.png.jpg");
assert.equal(PARENTS_LANDING_CTA, "לחיפוש בייביסיטר עכשיו");
assert.match(PARENTS_LANDING_IOS_INSTALL_NOTE, /הוספה למסך הבית/);
assert.equal(PARENTS_LANDING_APP_STORE_URL, "https://apps.apple.com/il/app/anynanny/id6813214477");
assert.equal(PARENTS_LANDING_APP_STORE_URL, APP_LANDING_APP_STORE_URL);
assert.equal(PARENTS_LANDING_GOOGLE_PLAY_URL, "https://play.google.com/store/apps/details?id=org.anynanny.app");
assert.equal(PARENTS_LANDING_GOOGLE_PLAY_URL, APP_LANDING_GOOGLE_PLAY_URL);
assert.equal(PARENTS_LANDING_OG_PATH, "/SEO pages/parents-landing-og.png");
assert.equal(PARENTS_LANDING_OG_URL, "https://www.anynanny.org/SEO%20pages/parents-landing-og.png");

const parentHref = parentsLandingSignupHref("", false);
assert.equal(parentHref, "/");
assert.doesNotMatch(parentHref, /welcome|register|role=/);
assert.equal(parentsLandingSignupHref("utm_source=audit&utm_medium=cpc", true), "https://app.anynanny.org/?utm_source=audit&utm_medium=cpc");
assert.doesNotMatch(parentsLandingSignupHref("utm_source=audit", true), /welcome|register|role=|next=/);
assert.equal(parentsWebAppFallbackHref("", false), "/");
assert.equal(parentsWebAppFallbackHref("", true), "https://app.anynanny.org/");
assert.equal(parentsLandingSignupHref("", true), "https://app.anynanny.org/");
assert.doesNotMatch(parentsWebAppFallbackHref("", false), /apps\.apple\.com|play\.google/);
assert.doesNotMatch(parentsWebAppFallbackHref("", true), /www\.anynanny\.org|apps\.apple\.com|play\.google/);

const page = read("app/parents/page.tsx");
const landing = read("components/marketing/parents-landing.tsx");
const editorial = read("components/marketing/marketing-editorial-body.tsx");
const conversion = read("components/marketing/marketing-conversion-section.tsx");
const install = read("components/marketing/parents-web-app-install-button.tsx");
const css = read("components/marketing/parents-landing.module.css");
const shell = read("components/app-shell-gate.tsx");

assert.match(page, /canonical: PARENTS_LANDING_CANONICAL/);
assert.match(page, /title: PARENTS_LANDING_OG_TITLE/);
assert.match(page, /card: "summary_large_image"/);
assert.match(page, /index:\s*true/);
assert.doesNotMatch(page, /noindex/);
assert.equal(landing.match(/<h1 /g)?.length, 1);
assert.match(landing, /MarketingEditorialBody/);
assert.doesNotMatch(landing, /MarketingFreePlatformStatement/);
assert.match(read("components/marketing/marketing-portal.tsx"), /MarketingFreePlatformStatement/);
assert.match(landing, /MarketingConversionSection/);
assert.match(editorial, /<h2>/);
assert.match(editorial, /<p>/);
assert.match(landing, /dir="rtl"/);
assert.doesNotMatch(landing, /AnyNannyLogo|AnynannyMascotPortrait|PARENTS_LANDING_HERO_SRC/);
assert.match(landing, /chapter-3-artwork\.png/);
assert.match(landing, /אבא ואמא יושבים בבית קפה/);
assert.match(read("lib/marketing/content-pages.ts"), /action: "parent-search"/);
assert.match(read("lib/marketing/content-links.ts"), /"parent-search": appEntry/);
assert.match(editorial, /data-cta=\{contentCtaName/);
assert.match(conversion, /data-cta=\{contentCtaName\(action\)\}/);
assert.match(parentsContent.h1, /AnyNanny/);
assert.doesNotMatch(`${landing}\n${editorial}`, /תמיד יש בייביסיטריות זמינות/);
assert.doesNotMatch(landing, /play\.google\.com|apps\.apple\.com/);
assert.doesNotMatch(page, /play\.google\.com|apps\.apple\.com/);
assert.match(install, /isCurrentWebAppOrigin\(\)/);
assert.match(install, /assignWebAppEntry\(fallbackHref\)/);
assert.match(install, /DOMAIN_SEPARATION_ENABLED && !isCurrentWebAppOrigin\(\)/);
assert.match(install, /beforeinstallprompt/);
assert.match(install, /aria-label="להתקנת AnyNanny כ-Web App"/);
assert.match(install, /deferred\.prompt\(\)/);
assert.match(install, /PARENTS_LANDING_IOS_INSTALL_NOTE/);
assert.doesNotMatch(install, /apps\.apple\.com|play\.google\.com/);
assert.match(css, /overflow-x:\s*hidden/);
assert.match(css, /grid-template-columns:\s*minmax\(16rem, 34rem\)/);
assert.match(css, /max-width:\s*34rem/);
assert.match(css, /@media \(max-width: 800px\)/);
assert.match(css, /min-height:\s*3\.25rem/);
assert.match(css, /#001f3f/);
assert.match(css, /#3a9a44/);
assert.match(shell, /"\/parents"/);

const graph = buildParentsLandingStructuredData()["@graph"] as Array<{ "@type": string }>;
assert.deepEqual(
  graph.map((node) => node["@type"]),
  ["WebSite", "Organization", "WebPage", "BreadcrumbList"]
);

assert.equal(existsSync(resolve(root, "public/SEO pages/parents rest time.png")), true);
assert.equal(existsSync(resolve(root, "public/SEO pages/parents-landing-og.png")), true);
assert.equal(existsSync(resolve(root, "public/brand/anynanny-official-wordmark.png")), true);
assert.equal(existsSync(resolve(root, "public/anynanny-clean-transparent.png.jpg")), true);

const publicSitemap = buildPublicSitemap();
assert.ok(publicSitemap.some((entry) => entry.url === "https://www.anynanny.org/parents"));
const liveSitemap = sitemap();
assert.ok(liveSitemap.some((entry) => entry.url === "https://www.anynanny.org/parents"));

console.log("parents landing tests passed");
