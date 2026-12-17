import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appLandingSignupHref } from "../lib/marketing/app-landing";
import { buildMarketingContentLinks, contentCtaName } from "../lib/marketing/content-links";
import {
  CONVERSION_LEAD,
  CONVERSION_SUPPORT,
  FREE_PLATFORM_ACCESS,
  FREE_PLATFORM_LABEL,
  FREE_PLATFORM_LEAD,
  FREE_PLATFORM_PRICE,
  MARKETING_CONTENT_PAGES,
  SITTER_CHAPTERS,
  buildContentStructuredData,
  contentCanonical,
  contentPageByPath,
  contentPageBySlug,
  contentPlainText,
  marketingContentBadgePageId
} from "../lib/marketing/content-pages";
import { generalIosStoreHref, generalPlayStoreHref, generalWebAppHref } from "../lib/marketing/general-acquisition";
import { toAppEntryHref } from "../lib/hosts/app-entry";
import { buildPublicSitemap } from "../lib/seo/public-sitemap";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const EXPECTED = [
  { slug: "meet", path: "/marketing/meet", h1: "מה זה AnyNanny?", audience: "general" },
  {
    slug: "life",
    path: "/marketing/life",
    h1: "מפה לאוזן? הודעות בקבוצות? תראו מה AnyNanny מציעה!",
    audience: "parent"
  },
  {
    slug: "trust",
    path: "/marketing/trust",
    h1: "למה פרופיל מלא ואימות זהות כל כך חשובים כאן?",
    audience: "general"
  },
  {
    slug: "respect",
    path: "/marketing/respect",
    h1: "למה מדרגים בסוף כל משמרת? ואיך זה טוב גם לבייביסיטרית וגם למשפחה?",
    audience: "general"
  },
  {
    slug: "parents",
    path: "/parents",
    h1: "להורים — מה היתרון בלמצוא בייביסיטר ב־AnyNanny?",
    audience: "parent"
  },
  {
    slug: "sitters",
    path: "/marketing/sitters",
    h1: "לבייביסיטריות — למה כן לעשות משמרת דווקא עם האפליקציה?",
    audience: "sitter"
  },
  {
    slug: "profile",
    path: "/marketing/sitters/profile",
    h1: "איך להבליט את הפרופיל שלי ב־AnyNanny?",
    audience: "sitter"
  },
  {
    slug: "schedule",
    path: "/marketing/sitters/schedule",
    h1: "איך לנהל את עבודת הבייביסיטר בצורה מסודרת?",
    audience: "sitter"
  },
  {
    slug: "choose",
    path: "/marketing/sitters/choose",
    h1: "גם פה את מחליטה עם מי לעבוד",
    audience: "sitter"
  },
  {
    slug: "reputation",
    path: "/marketing/sitters/reputation",
    h1: "איך לבנות לעצמך שם טוב, כדי שגם המשפחה הבאה תבחר דווקא בך?",
    audience: "sitter"
  },
  { slug: "preview", path: "/marketing/preview", h1: "רוצים לראות איך זה עובד?", audience: "general" }
] as const;

assert.equal(MARKETING_CONTENT_PAGES.length, 11);
assert.equal(new Set(MARKETING_CONTENT_PAGES.map((page) => page.path)).size, 11);
assert.equal(new Set(MARKETING_CONTENT_PAGES.map((page) => page.seoTitle)).size, 11);

for (const expected of EXPECTED) {
  const page = contentPageBySlug(expected.slug);
  assert.ok(page);
  assert.equal(page.path, expected.path);
  assert.equal(page.h1, expected.h1);
  assert.equal(page.audience, expected.audience);
  assert.equal(contentPageByPath(expected.path)?.slug, expected.slug);
  assert.equal(contentCanonical(page.path), `https://www.anynanny.org${page.path}`);
  assert.equal((page.h1.match(/./g) ?? []).length > 0, true);
  const data = buildContentStructuredData(page);
  const types = (data["@graph"] as Array<{ "@type": string }>).map((node) => node["@type"]);
  assert.deepEqual(types, ["WebPage", "BreadcrumbList"]);
  assert.equal(JSON.stringify(data).includes("AggregateRating"), false);
  assert.equal(JSON.stringify(data).includes('"Review"'), false);
  assert.match(page.description, /\S/);
  assert.doesNotMatch(page.seoTitle, /H1|CTA|SHARED/);
}

assert.equal(FREE_PLATFORM_LABEL, "הצהרה:");
assert.equal(FREE_PLATFORM_LEAD, "AnyNanny היא חינמית. לכולם. נקודה.");
assert.equal(FREE_PLATFORM_PRICE, "אין דמי מנוי. אין דמי הרשמה.");
assert.equal(FREE_PLATFORM_ACCESS, "השימוש חופשי לבייביסיטריות ולהורים!");
assert.equal(CONVERSION_LEAD, "אין דמי מנוי. אין דמי הרשמה.");
assert.equal(CONVERSION_SUPPORT, "השימוש חופשי לבייביסיטריות ולהורים!");

const published =
  "מאחורי כל דירוג שמתפרסם ב־AnyNanny עומדת משמרת שהושלמה במערכת, כולל אישור התשלום לבייביסיטרית.";
assert.match(contentPlainText(contentPageBySlug("life")!), new RegExp(published));
assert.match(contentPlainText(contentPageBySlug("respect")!), new RegExp(published));

const allCopy = MARKETING_CONTENT_PAGES.map((page) => contentPlainText(page)).join("\n");
for (const forbidden of [
  "בינה מלאכותית",
  "תמיד יש בייביסיטריות זמינות",
  "חשבון בנק",
  "הזמנת משפחה",
  "תעריף מומלץ",
  "כל הפרופילים מאומתים",
  "מונה משמרות",
  "H1:",
  "SHARED OPENING"
]) {
  assert.equal(allCopy.includes(forbidden), false, forbidden);
}

assert.match(allCopy, /אולי בתוך 15 דקות כבר תמצאו/);
assert.match(allCopy, /אינו מבטיח את איכות העבודה או את הבטיחות/);
assert.match(allCopy, /אימות זהות לבחירתם|אימות הזהות הוא לבחירתך|תהליך אימות זהות לבחירתם/);
assert.match(allCopy, /תיעוד וסיכום כספי/);
assert.match(allCopy, /בהתאם לתהליך הפנייה באפליקציה/);
assert.match(allCopy, /גם האפשרות הזאת חינמית/);
assert.doesNotMatch(allCopy, /Bit|PayBox|מזומן/);

const ctaLabels = MARKETING_CONTENT_PAGES.flatMap((page) =>
  page.sections.flatMap((section) =>
    section.blocks.flatMap((block) => (block.kind === "cta" ? [block.label] : []))
  )
);
for (const label of [
  "בואו להכיר את AnyNanny",
  "נסו דרך חדשה למצוא בייביסיטר",
  "השלימו את הפרופיל שלכם ב־AnyNanny",
  "התחילו לבנות לעצמכם שם טוב ב־AnyNanny",
  "לחיפוש בייביסיטר עכשיו",
  "חפשו בייביסיטרית באזור שלכם",
  "הצטרפי ל־AnyNanny והתחילי לבנות לעצמך שם טוב",
  "תני בוסט לפרופיל שלך",
  "לסידור העבודה שלי",
  "למשמרות שלי",
  "לארנק שלי",
  "הצטרפי ל־AnyNanny",
  "התחילי לבנות לעצמך שם טוב ב־AnyNanny",
  "🎬 התנסות באפליקציה — DEMO"
]) {
  assert.equal(ctaLabels.includes(label), true, label);
}

assert.equal(SITTER_CHAPTERS.length, 4);
assert.ok(contentPageBySlug("sitters")?.sections.some((section) => section.blocks.some((block) => block.kind === "cards")));
assert.ok(contentPageBySlug("preview")?.sections.some((section) => section.blocks.some((block) => block.kind === "demo")));

const search = "utm_source=a&utm_medium=b&utm_campaign=c&utm_content=d&utm_term=e&foo=no";
const links = buildMarketingContentLinks(search);
assert.equal(links.app, generalWebAppHref(search));
assert.equal(links["parent-search"], links.app);
assert.equal(links["sitter-signup"], appLandingSignupHref("sitter", search));
assert.equal(links["profile-boost"], `${toAppEntryHref("/sitter/profile-boost")}?utm_source=a&utm_medium=b&utm_campaign=c&utm_content=d&utm_term=e`);
assert.match(links.availability, /\/sitter\/availability\?/);
assert.match(links.shifts, /\/sitter\/shifts\?/);
assert.match(links.wallet, /\/sitter\/wallet\?/);
assert.equal(links.demo, "#anynanny-demo");
assert.equal(links.appStore, generalIosStoreHref(search));
assert.equal(links.play, generalPlayStoreHref(search));
for (const href of Object.values(links)) {
  assert.doesNotMatch(href, /foo=no/);
}
assert.equal(contentCtaName("app"), "web-app");
assert.equal(contentCtaName("parent-search"), "parent-search");
assert.equal(contentCtaName("demo"), "demo");

const urls = buildPublicSitemap().map((entry) => entry.url);
for (const chapter of SITTER_CHAPTERS) {
  assert.equal(urls.includes(`https://www.anynanny.org${chapter.path}`), true);
}
assert.equal(urls.includes("https://www.anynanny.org/story"), true);
assert.equal(urls.includes("https://www.anynanny.org/babysitter"), true);

const copy = read("lib/marketing/copy.ts");
const home = read("components/marketing/conversion-home.tsx");
assert.match(copy, /heading: "בואו להכיר את AnyNanny"/);
assert.doesNotMatch(copy, /מפה לאוזן\? הודעות בקבוצות/);
assert.match(home, /פשוט למצוא זמן לחיים/);
assert.match(home, /מה זה AnyNanny\?/);
assert.match(home, /label: "מפה לאוזן\?"/);
assert.doesNotMatch(home, /מפה לאוזן\? הודעות בקבוצות\?/);
assert.doesNotMatch(read("components/marketing/marketing-campaign-modal.tsx"), /מה זה AnyNanny/);

const statement = read("components/marketing/marketing-free-platform-statement.tsx");
assert.match(statement, /FREE_PLATFORM_PRICE/);
assert.match(statement, /FREE_PLATFORM_ACCESS/);
assert.doesNotMatch(statement, /לא ההורים ולא הבייביסיטריות משלמים/);
for (const page of MARKETING_CONTENT_PAGES) {
  assert.equal(marketingContentBadgePageId(page.path), page.slug);
}
assert.equal(marketingContentBadgePageId("/story"), null);
assert.equal(marketingContentBadgePageId("/babysitter"), null);
assert.equal(marketingContentBadgePageId("/"), null);
const portal = read("components/marketing/marketing-portal.tsx");
assert.match(portal, /MarketingFreePlatformStatement/);
assert.doesNotMatch(portal, /MarketingContentTopBadges/);
assert.match(read("components/marketing/marketing-sidebar.tsx"), /placement="sidebar"/);
assert.match(read("components/marketing/marketing-home.module.css"), /sidebarStoreLink img\[src\$="google-play-badge-en.png"\]/);
assert.match(read("components/marketing/marketing-header.tsx"), /contentLayout/);
assert.match(read("components/marketing/marketing-header.tsx"), /לדף הקודם/);
assert.match(read("components/marketing/marketing-header.tsx"), /חזרה לדף הבית/);
const conversion = read("components/marketing/marketing-conversion-section.tsx");
const editorialCss = read("components/marketing/marketing-editorial.module.css");
const editorial = read("components/marketing/marketing-editorial-body.tsx");
assert.match(statement, /FREE_PLATFORM_LEAD/);
assert.match(statement, /statementBody/);
assert.doesNotMatch(conversion, /CONVERSION_LEAD|CONVERSION_SUPPORT|MarketingStoreBadges/);
assert.match(conversion, /data-cta-placement="closing"/);
assert.match(editorialCss, /#00345b/);
assert.match(editorialCss, /#187b35/);
assert.match(editorialCss, /max-width:\s*min\(100%,\s*440px\)/);
assert.match(editorialCss, /justify-content:\s*center/);
assert.match(conversion, /data-cta-page=\{pageId\}/);
assert.match(editorial, /data-cta-placement=\{placement\}/);
assert.match(editorial, /id="anynanny-demo"/);
assert.match(editorial, /PreviewRoleDemos/);
assert.match(read("components/marketing/marketing-store-badges.tsx"), /data-cta="app-store"/);
assert.match(read("components/marketing/marketing-store-badges.tsx"), /data-cta="google-play"/);
assert.match(read("app/marketing/[topic]/page.tsx"), /buildContentStructuredData/);
assert.match(read("app/marketing/sitters/[guide]/page.tsx"), /generateStaticParams/);
assert.doesNotMatch(read("app/robots.ts"), /sitters\/profile/);

console.log("marketing content pages: ok");
