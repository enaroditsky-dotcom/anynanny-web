import { readStudentJobsUtm, utmSearchFromRecord } from "@/lib/marketing/student-jobs";

export { utmSearchFromRecord };

export const HANUKKAH_PATH = "/hanukkah";
export const HANUKKAH_CANONICAL = "https://www.anynanny.org/hanukkah";
export const HANUKKAH_TITLE = "חיפוש בייביסיטר בחנוכה ובכל ימות השנה | AnyNanny";
export const HANUKKAH_DESCRIPTION =
  "מחפשים בייביסיטר? חפשו לפי עיר, תאריך וזמינות, צפו בפרופילים, דירוגים ופרופילים עם זהות מאומתת וצרו קשר ישיר ללא מנוי וללא תשלום עבור החיפוש והקשר.";

export const HANUKKAH_OG_TITLE = "חג חנוכה שמח! פשוט למצוא אור בחיים | AnyNanny";
export const HANUKKAH_OG_DESCRIPTION =
  "מחפשים בייביסיטר בחנוכה? חפשו לפי עיר, תאריך וזמינות עם AnyNanny.";

export const HANUKKAH_H1 = "חיפוש בייביסיטר בחנוכה ובכל ימות השנה";
export const HANUKKAH_SLOGAN = "פשוט למצוא אור בחיים";

export const HANUKKAH_WEB_APP_URL = "https://app.anynanny.org";
export const HANUKKAH_APP_STORE_URL = "https://apps.apple.com/il/app/anynanny/id6813214477";
export const HANUKKAH_PLAY_URL = "https://play.google.com/store/apps/details?id=org.anynanny.app";

export const HANUKKAH_WEB_APP_LABEL = "כניסה לאפליקציית AnyNanny";
export const HANUKKAH_WEB_APP_VISIBLE = "היכנסו לאפליקציה";
export const HANUKKAH_APP_STORE_LABEL = "הורדת AnyNanny מ-App Store";
export const HANUKKAH_PLAY_LABEL = "הורדת AnyNanny מ-Google Play";

export const HANUKKAH_POSTER_WIDTH = 1350;
export const HANUKKAH_POSTER_HEIGHT = 1165;
export const HANUKKAH_POSTER_SRC = "/SEO pages/חג חנוכה שמח עם סביבון מוזהב.png";
export const HANUKKAH_POSTER_ALT = "חג חנוכה שמח עם AnyNanny. פשוט למצוא אור בחיים.";

export const HANUKKAH_OG_IMAGE_PATH = "/SEO pages/hanukkah-og.png";
export const HANUKKAH_OG_IMAGE_WIDTH = 1200;
export const HANUKKAH_OG_IMAGE_HEIGHT = 630;
export const HANUKKAH_OG_IMAGE_ALT = "חג חנוכה שמח! פשוט למצוא אור בחיים — AnyNanny";
export const HANUKKAH_OG_IMAGE_URL = `https://www.anynanny.org${encodeURI(HANUKKAH_OG_IMAGE_PATH)}`;

/**
 * Painted-button rectangles in source pixels.
 * Measured from the approved 1350×1165 poster, not estimated.
 */
export const HANUKKAH_HOTSPOTS = {
  webapp: { x: 430, y: 926, width: 455, height: 74 },
  appStore: { x: 430, y: 1022, width: 224, height: 66 },
  play: { x: 674, y: 1022, width: 224, height: 66 }
} as const;

/**
 * Painted menorah flames in source pixels, left to right.
 * The fifth flame is the elevated shamash.
 * Measured from the approved 1350×1165 poster.
 */
export const HANUKKAH_FLAMES = [
  { id: "left-1", x: 480, y: 294, width: 34, height: 44, duration: 1.12, delay: -0.35, sway: 1.05 },
  { id: "left-2", x: 518, y: 294, width: 34, height: 44, duration: 1.74, delay: -1.2, sway: 0.72 },
  { id: "left-3", x: 558, y: 294, width: 34, height: 44, duration: 0.86, delay: -0.15, sway: 1.28 },
  { id: "left-4", x: 596, y: 294, width: 34, height: 44, duration: 1.48, delay: -0.9, sway: 0.84 },
  { id: "shamash", x: 646, y: 266, width: 36, height: 56, duration: 1.28, delay: -0.55, sway: 1.12 },
  { id: "right-1", x: 695, y: 294, width: 34, height: 44, duration: 2.05, delay: -1.55, sway: 0.68 },
  { id: "right-2", x: 731, y: 294, width: 34, height: 44, duration: 1.02, delay: -0.22, sway: 1.22 },
  { id: "right-3", x: 769, y: 294, width: 34, height: 44, duration: 1.62, delay: -1.05, sway: 0.9 },
  { id: "right-4", x: 807, y: 294, width: 34, height: 44, duration: 1.36, delay: -0.48, sway: 1.08 }
] as const;

export type HanukkahHotspot = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type HanukkahHotspotPercents = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export function hanukkahHotspotPercents(rect: HanukkahHotspot): HanukkahHotspotPercents {
  return {
    left: (rect.x / HANUKKAH_POSTER_WIDTH) * 100,
    top: (rect.y / HANUKKAH_POSTER_HEIGHT) * 100,
    width: (rect.width / HANUKKAH_POSTER_WIDTH) * 100,
    height: (rect.height / HANUKKAH_POSTER_HEIGHT) * 100
  };
}

export const HANUKKAH_BENEFITS = [
  {
    title: "חיפוש פשוט ומהיר",
    body: "לפי עיר, תאריך וזמינות."
  },
  {
    title: "פרופילים מפורטים",
    body: "ניסיון, מידע, דירוגים וחוות דעת."
  },
  {
    title: "פרופילים עם זהות מאומתת",
    body: "סימון ברור למשתמשים שהשלימו אימות זהות."
  },
  {
    title: "ללא מנוי וללא תשלום",
    body: "עבור החיפוש והקשר."
  },
  {
    title: "יצירת קשר ישיר",
    body: "בלי מתווכים מיותרים."
  }
] as const;

/**
 * Copies only the existing campaign UTM allowlist onto the Web App URL.
 * Store links stay untouched. Other query params are not forwarded.
 */
export function hanukkahWebAppHref(search: string | URLSearchParams = ""): string {
  const utm = readStudentJobsUtm(search);
  const url = new URL(`${HANUKKAH_WEB_APP_URL}/`);
  utm.forEach((value, key) => {
    url.searchParams.set(key, value);
  });
  if (!url.search) return HANUKKAH_WEB_APP_URL;
  return url.toString();
}
