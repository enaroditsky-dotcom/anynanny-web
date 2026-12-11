/**
 * Homepage poster takeover for campaign `hanukkah_landing_2026`.
 *
 * The start and end are fixed constants in Asia/Jerusalem. They are not
 * derived from the visitor's clock. Replace both instants in the production
 * approval commit so the start is that approval time and the end is exactly
 * 48 hours later. The values below are the local verification window.
 */

export const HANUKKAH_LANDING_CAMPAIGN_ID = "hanukkah_landing_2026";
export const HANUKKAH_LANDING_TIME_ZONE = "Asia/Jerusalem";
export const HANUKKAH_LANDING_STARTS_AT = "2026-12-11T12:00:00+02:00";
export const HANUKKAH_LANDING_ENDS_AT = "2026-12-13T12:00:00+02:00";
export const HANUKKAH_LANDING_DURATION_MS = 48 * 60 * 60 * 1000;

export const HANUKKAH_LANDING_POSTER_SRC =
  "/marketing/hanukkah-landing-2026/anynanny-hanukkah-festive-poster.png";
export const HANUKKAH_LANDING_POSTER_WIDTH = 1350;
export const HANUKKAH_LANDING_POSTER_HEIGHT = 1165;
export const HANUKKAH_LANDING_POSTER_BYTES = 1900801;
export const HANUKKAH_LANDING_POSTER_SHA256 =
  "fe8379753c4470407bed89af6ad29d7d28b6f3d7ad5c9764539fed042d083ee0";

export const HANUKKAH_LANDING_MOBILE_POSTER_SRC =
  "/marketing/hanukkah-landing-2026/anynanny-hanukkah-festive-poster-mobile.png";
export const HANUKKAH_LANDING_MOBILE_POSTER_WIDTH = 941;
export const HANUKKAH_LANDING_MOBILE_POSTER_HEIGHT = 1672;
export const HANUKKAH_LANDING_MOBILE_POSTER_BYTES = 2051618;
export const HANUKKAH_LANDING_MOBILE_POSTER_SHA256 =
  "0f9b5dd7032de49ed88f7d9a3c4ad20ed1a2ca88922780062704bd9f847c8b6e";

export const HANUKKAH_LANDING_APP_URL = "https://app.anynanny.org/";
export const HANUKKAH_LANDING_APP_STORE_URL = "https://apps.apple.com/il/app/anynanny/id6813214477";
export const HANUKKAH_LANDING_PLAY_URL = "https://play.google.com/store/apps/details?id=org.anynanny.app";

export const HANUKKAH_LANDING_CLOSE_LABEL = "סגירת הפוסטר וחזרה לאתר";
export const HANUKKAH_LANDING_APP_LABEL = "היכנסו לאפליקציה";
export const HANUKKAH_LANDING_APP_STORE_LABEL = "הורדת AnyNanny מ-App Store";
export const HANUKKAH_LANDING_PLAY_LABEL = "הורדת AnyNanny מ-Google Play";
export const HANUKKAH_LANDING_POSTER_ALT = "פוסטר חנוכה של AnyNanny: חג חנוכה שמח, היכנסו לאפליקציה";

/**
 * Painted-button rectangles in source pixels of the 1350×1165 desktop poster.
 * The green capsule excludes the side sparkles. The store badges exclude
 * the gap between them and the cursor sitting on the green button.
 */
export const HANUKKAH_LANDING_HOTSPOTS = {
  webapp: { x: 432, y: 928, width: 456, height: 60 },
  appStore: { x: 434, y: 1028, width: 216, height: 54 },
  play: { x: 677, y: 1028, width: 217, height: 54 }
} as const;

/**
 * Painted-button rectangles in source pixels of the 941×1672 mobile poster.
 * The green capsule excludes the side sparkles. The store badges are the
 * black rounded rectangles, with the gap between them left clear.
 */
export const HANUKKAH_LANDING_MOBILE_HOTSPOTS = {
  webapp: { x: 168, y: 1298, width: 600, height: 105 },
  appStore: { x: 158, y: 1458, width: 292, height: 85 },
  play: { x: 484, y: 1458, width: 298, height: 85 }
} as const;

export type HanukkahLandingHotspot = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type HanukkahLandingEventName = "poster_displayed" | "close" | "app_cta" | "app_store" | "google_play";

export type HanukkahLandingPhase = "before" | "active" | "after";

export function hanukkahLandingPhase(now: Date): HanukkahLandingPhase {
  const start = Date.parse(HANUKKAH_LANDING_STARTS_AT);
  const end = Date.parse(HANUKKAH_LANDING_ENDS_AT);
  const time = now.getTime();
  if (time < start) return "before";
  if (time >= end) return "after";
  return "active";
}

export function isHanukkahLandingTakeoverActive(now: Date): boolean {
  return hanukkahLandingPhase(now) === "active";
}

export function hanukkahLandingHotspotStyle(
  rect: HanukkahLandingHotspot,
  poster: { width: number; height: number }
) {
  return {
    left: `${(rect.x / poster.width) * 100}%`,
    top: `${(rect.y / poster.height) * 100}%`,
    width: `${(rect.width / poster.width) * 100}%`,
    height: `${(rect.height / poster.height) * 100}%`
  };
}

export function hanukkahLandingEventName(name: HanukkahLandingEventName): string {
  return `${HANUKKAH_LANDING_CAMPAIGN_ID}_${name}`;
}

type AnalyticsHost = {
  dataLayer?: object[];
  gtag?: (command: string, eventName: string, params?: Record<string, string>) => void;
};

/**
 * Forwards a campaign event when an analytics host is already present.
 * Does not load a new analytics provider.
 */
export function recordHanukkahLandingEvent(name: HanukkahLandingEventName, host?: AnalyticsHost) {
  const scope = host ?? (typeof document === "undefined" ? null : (globalThis as AnalyticsHost));
  if (!scope) return;
  const event = hanukkahLandingEventName(name);
  const params = { campaign: HANUKKAH_LANDING_CAMPAIGN_ID };
  if (Array.isArray(scope.dataLayer)) scope.dataLayer.push({ event, ...params });
  if (typeof scope.gtag === "function") scope.gtag("event", event, params);
}
