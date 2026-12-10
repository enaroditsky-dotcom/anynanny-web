import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  WELCOME_HOMEPAGE_PLAY_LABEL,
  WELCOME_HOMEPAGE_REPLAY_LABEL,
  WELCOME_VIDEO_SRC
} from "../lib/welcome/constants";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const landing = read("components/home/application-home-page.tsx");
const homepageVideo = read("components/welcome/homepage-welcome-video.tsx");
const welcomePlayer = read("components/welcome/welcome-video-player.tsx");
const welcomeFlow = read("components/welcome/welcome-flow-page.tsx");
const videoPath = resolve(root, "public/welcome/anynanny-welcome.mp4");

assert.equal(existsSync(videoPath), true);
assert.ok(statSync(videoPath).size > 1_000_000);
assert.equal(WELCOME_VIDEO_SRC, "/welcome/anynanny-welcome.mp4");

assert.match(landing, /HomepageWelcomeVideo/);
assert.match(landing, /AnyNannyEntryBrand/);
assert.doesNotMatch(landing, /AnyNannyLogo/);
assert.doesNotMatch(landing, /AnynannyMascotPortrait/);
assert.match(landing, /פשוט למצוא זמן לחיים/);
assert.doesNotMatch(landing, /AnyNannyWordmark/);
assert.doesNotMatch(landing, /צפו בסרטון קצר שמסביר איך AnyNanny/);

const entryBrand = read("components/brand/anynanny-entry-brand.tsx");
assert.match(entryBrand, /AnyNanny logo new\.png/);
assert.match(entryBrand, /anynanny-official-wordmark new\.png/);
assert.match(entryBrand, /aspectRatio: "1 \/ 1"/);
assert.match(entryBrand, /aspectRatio: "2172 \/ 724"/);
assert.match(entryBrand, /object-contain/);
assert.doesNotMatch(entryBrand, /anynanny-official-wordmark\.png"/);
assert.doesNotMatch(entryBrand, /anynanny-clean-transparent/);

const wordmarkPath = resolve(root, "public/brand/anynanny-official-wordmark.png");
assert.equal(existsSync(wordmarkPath), true);
assert.ok(statSync(wordmarkPath).size > 50_000);
assert.equal(existsSync(resolve(root, "public/brand/anynanny-wordmark.jpg")), false);
assert.equal(existsSync(resolve(root, "public/brand/anynanny-wordmark.png")), false);
assert.equal(existsSync(resolve(root, "components/brand/anynanny-wordmark.tsx")), false);

const logo = read("components/brand/anynanny-logo.tsx");
assert.match(logo, /ANYNANNY_WORDMARK_SRC = "\/brand\/anynanny-official-wordmark\.png"/);
assert.match(logo, /alt=\{decorative \? "" : "AnyNanny"\}/);
assert.match(logo, /object-contain/);
assert.match(logo, /bg-transparent/);
assert.match(logo, /header:/);
assert.match(logo, /hero:/);
assert.doesNotMatch(logo, /anynanny-wordmark\.jpg/);
assert.doesNotMatch(logo, /anynanny-wordmark\.png/);
assert.doesNotMatch(logo, /<svg/);
assert.doesNotMatch(logo, /strokeWidth/);

const appLogo = read("components/brand/anynanny-app-logo.tsx");
const headerVariant = read("lib/brand/header-variant.ts");
assert.match(headerVariant, /לוגו AnyNanny עם מטפלת מחייכת\.png/);
assert.match(headerVariant, /\/brand\/header-hanukkah\.png/);
assert.match(headerVariant, /ACTIVE_HEADER_VARIANT: HeaderVariant = "hanukkah"/);
assert.match(headerVariant, /HEADER_IMAGE_ASPECT_RATIO = "2172 \/ 724"/);
assert.equal(existsSync(resolve(root, "public/brand/לוגו AnyNanny עם מטפלת מחייכת.png")), true);
assert.equal(existsSync(resolve(root, "public/brand/header-hanukkah.png")), true);
assert.match(appLogo, /headerVariantSrc\(\)/);
assert.match(appLogo, /HEADER_IMAGE_ASPECT_RATIO/);
assert.match(appLogo, /object-contain/);
assert.match(appLogo, /shell:/);
assert.match(appLogo, /header:/);
assert.doesNotMatch(appLogo, /header-hanukkah\.png/);

const marketingHeader = read("components/marketing/marketing-header.tsx");
const marketingHeaderCss = read("components/marketing/marketing-home.module.css");
assert.match(marketingHeader, /ANYNANNY_APP_LOGO_SRC/);
assert.match(marketingHeader, /data-header-variant=\{ACTIVE_HEADER_VARIANT\}/);
assert.match(marketingHeader, /headerLockupFull/);
assert.match(marketingHeaderCss, /data-header-variant="hanukkah"/);
assert.match(marketingHeaderCss, /object-fit: contain/);
assert.match(marketingHeaderCss, /aspect-ratio: 1818 \/ 554/);

const appHeader = read("components/app-shell-header.tsx");
assert.match(appHeader, /AnyNannyAppLogo/);
assert.match(appHeader, /variant="shell"/);
assert.doesNotMatch(appHeader, /AnyNannyLogo/);
assert.doesNotMatch(appHeader, /anynanny-clean-transparent/);
assert.doesNotMatch(appHeader, /anynanny_clean/);
assert.doesNotMatch(appHeader, /Any<span className="text-emerald-600">Nanny<\/span>/);

const mainLayout = read("components/layout/MainLayout.tsx");
assert.match(mainLayout, /AnyNannyAppLogo/);
assert.match(mainLayout, /variant="header"/);
assert.doesNotMatch(mainLayout, /AnyNannyLogo/);
assert.doesNotMatch(mainLayout, /anynanny_clean/);
assert.doesNotMatch(mainLayout, /text-\[#00A86B\]">Nanny/);

const signUp = read("app/auth/sign-up/page.tsx");
assert.match(signUp, /AnyNannyLogo/);
assert.match(signUp, /variant="hero"/);
assert.match(signUp, /AnyNannyScreenBrand/);
assert.doesNotMatch(signUp, /darkColor/);

const screenBrand = read("components/brand/anynanny-screen-brand.tsx");
assert.match(screenBrand, /ACTIVE_HEADER_VARIANT === "default"/);
assert.match(screenBrand, /AnyNannyLogo/);
assert.match(screenBrand, /AnyNannyAppLogo/);

const verified = read("app/auth/verified/page.tsx");
assert.match(verified, /AnyNannyScreenBrand/);
assert.doesNotMatch(verified, /<span className="text-xl font-bold text-\[#001F3F\]">AnyNanny<\/span>/);

const login = read("app/auth/login/page.tsx");
assert.match(login, /AnyNannyScreenBrand/);
const register = read("app/register/page.tsx");
assert.match(register, /AnyNannyScreenBrand/);
assert.match(welcomeFlow, /AnyNannyScreenBrand/);
assert.match(welcomeFlow, /ברוכים הבאים ל-AnyNanny/);
assert.doesNotMatch(welcomeFlow, /text-\[#B8860B\]">AnyNanny/);
const nowHero = read("components/parent/anynanny-now-hero.tsx");
assert.match(nowHero, /AnyNannyLogo/);
assert.doesNotMatch(nowHero, /text-\[#00A86B\]">Nanny/);
assert.match(landing, /welcomeSignupHref\(profileRole/);
assert.match(landing, /action === "register"/);
assert.match(landing, /router\.push\(`\/login\?\$\{qs\.toString\(\)\}`\)/);
const brandAt = landing.indexOf("<AnyNannyEntryBrand");
const sloganAt = landing.indexOf("פשוט למצוא זמן לחיים");
const badgesAt = landing.indexOf("app-store-badge-he.svg");
const loginAt = landing.indexOf("כניסה");
const registerAt = landing.indexOf(">להרשמה<");
const videoAt = landing.indexOf("<HomepageWelcomeVideo");
const footerAt = landing.indexOf("© 2026 AnyNanny");
assert.ok(brandAt >= 0 && brandAt < sloganAt);
assert.ok(sloganAt < badgesAt);
assert.ok(badgesAt < loginAt);
assert.ok(loginAt < registerAt);
assert.ok(registerAt < videoAt);
assert.ok(videoAt < footerAt);
assert.match(landing, /app-store-badge-he\.svg/);
assert.match(landing, /google-play-badge-en\.png/);
assert.doesNotMatch(landing, /google-play-badge-he\.png/);
assert.doesNotMatch(landing, /כעת ב-Google Play/);
assert.match(landing, /alt="Get it on Google Play"/);
assert.match(landing, /https:\/\/apps\.apple\.com\/il\/app\/anynanny\/id6813214477/);
assert.match(landing, /https:\/\/play\.google\.com\/store\/apps\/details\?id=org\.anynanny\.app/);
assert.match(landing, /rel="noopener noreferrer"/);
assert.match(landing, /© 2026 AnyNanny/);
assert.doesNotMatch(landing, /הורים ובייביסיטריות — כל הקהילה במקום אחד/);
assert.doesNotMatch(landing, /עוד ב־AnyNanny/);
assert.doesNotMatch(landing, /מחפשים בייביסיטר\?/);
assert.doesNotMatch(landing, /רוצה לעבוד כבייביסיטר\?/);
assert.doesNotMatch(landing, /עבודה בבייביסיטר לסטודנטיות/);
assert.doesNotMatch(landing, /MarketingPrivacyLink/);

assert.match(homepageVideo, /הכירו את AnyNanny ב־10 שניות/);
assert.doesNotMatch(homepageVideo, /צפו בסרטון קצר שמסביר איך AnyNanny/);
assert.match(homepageVideo, /רוצים להצטרף\? התחילו כאן/);
assert.match(homepageVideo, /10 שניות/);
assert.match(homepageVideo, /WELCOME_VIDEO_SRC/);
assert.match(homepageVideo, /WELCOME_HOMEPAGE_PLAY_LABEL/);
assert.match(homepageVideo, /WELCOME_HOMEPAGE_REPLAY_LABEL/);
assert.match(homepageVideo, /type="button"/);
assert.match(homepageVideo, /aria-label=\{hasEnded \? WELCOME_HOMEPAGE_REPLAY_LABEL : WELCOME_HOMEPAGE_PLAY_LABEL\}/);
assert.equal(WELCOME_HOMEPAGE_PLAY_LABEL.includes("הפעלת"), true);
assert.equal(WELCOME_HOMEPAGE_REPLAY_LABEL.includes("חוזרת"), true);

assert.doesNotMatch(homepageVideo, /import .*anynanny-welcome/);
assert.doesNotMatch(homepageVideo, /\bautoPlay\b/);
assert.doesNotMatch(homepageVideo, /muted=\{true\}/);
assert.doesNotMatch(homepageVideo, /preload="auto"/);
assert.match(homepageVideo, /preload="metadata"/);
assert.match(homepageVideo, /playsInline/);
assert.match(homepageVideo, /controls=\{hasStarted && !hasEnded\}/);

assert.doesNotMatch(welcomeFlow, /HomepageWelcomeVideo/);
assert.match(welcomePlayer, /autoPlay/);
assert.match(welcomeFlow, /WelcomeVideoPlayer/);

console.log("test-homepage-welcome-video: PASS");
