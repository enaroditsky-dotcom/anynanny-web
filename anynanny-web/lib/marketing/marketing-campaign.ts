import { generalWebAppHref } from "@/lib/marketing/general-acquisition";
import { APP_LANDING_APP_STORE_URL, APP_LANDING_GOOGLE_PLAY_URL } from "@/lib/marketing/app-landing";
import { withStoreCampaign } from "@/lib/marketing/site-nav";

/**
 * One promotional card over the www marketing homepage.
 * Dates are absolute instants. Null means the side of the window is open.
 * The selector never returns more than one campaign.
 */

export type MarketingCampaignHotspot = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type MarketingCampaign = {
  id: string;
  enabled: boolean;
  startDate: string | null;
  endDate: string | null;
  posterSrc: string;
  posterWidth: number;
  posterHeight: number;
  posterAlt: string;
  dialogLabel: string;
  closeLabel: string;
  webAppLabel: string;
  appStoreLabel: string;
  playLabel: string;
  hotspots: {
    appStore: MarketingCampaignHotspot;
    play: MarketingCampaignHotspot;
    webApp: MarketingCampaignHotspot;
  };
};

export const MARKETING_CAMPAIGN_APP_STORE_URL = APP_LANDING_APP_STORE_URL;
export const MARKETING_CAMPAIGN_PLAY_URL = APP_LANDING_GOOGLE_PLAY_URL;

/**
 * Painted controls on the approved 1122×1402 poster.
 * Edges include the antialiased rim of each control and exclude the gap
 * between the store badges and the green wave under the primary button.
 */
export const ANYNANNY_EVERGREEN_2026: MarketingCampaign = {
  id: "anynanny_evergreen_2026",
  enabled: true,
  startDate: null,
  endDate: null,
  posterSrc: "/marketing/campaigns/anynanny-evergreen/anynanny-evergreen-poster.png",
  posterWidth: 1122,
  posterHeight: 1402,
  posterAlt:
    "פוסטר AnyNanny: מחפשים בייביסיטר? בייביסיטריות לכל משפחה, עם הורדה ל-App Store ול-Google Play וכניסה לאפליקציה.",
  dialogLabel: "AnyNanny — מציאת בייביסיטר",
  closeLabel: "סגירה והמשך לאתר AnyNanny",
  webAppLabel: "לחפש בייביסיטר עכשיו",
  appStoreLabel: "הורדת AnyNanny ב-App Store",
  playLabel: "הורדת AnyNanny ב-Google Play",
  hotspots: {
    appStore: { x: 208, y: 200, width: 379, height: 120 },
    play: { x: 606, y: 200, width: 429, height: 120 },
    webApp: { x: 103, y: 1110, width: 912, height: 180 }
  }
};

export const MARKETING_CAMPAIGNS: readonly MarketingCampaign[] = [ANYNANNY_EVERGREEN_2026];

export function marketingCampaignDismissKey(campaignId: string): string {
  return `${campaignId}_dismissed`;
}

export function isMarketingCampaignInWindow(campaign: MarketingCampaign, now: Date): boolean {
  if (!campaign.enabled) return false;
  const time = now.getTime();
  if (campaign.startDate !== null) {
    const start = Date.parse(campaign.startDate);
    if (!Number.isFinite(start) || time < start) return false;
  }
  if (campaign.endDate !== null) {
    const end = Date.parse(campaign.endDate);
    if (!Number.isFinite(end) || time >= end) return false;
  }
  return true;
}

/** The first in-window campaign. Later matches stay inactive so only one card can show. */
export function selectActiveMarketingCampaign(
  now: Date,
  campaigns: readonly MarketingCampaign[] = MARKETING_CAMPAIGNS
): MarketingCampaign | null {
  for (const campaign of campaigns) {
    if (isMarketingCampaignInWindow(campaign, now)) return campaign;
  }
  return null;
}

export function marketingCampaignHotspotPercents(
  rect: MarketingCampaignHotspot,
  poster: { width: number; height: number }
) {
  return {
    left: (rect.x / poster.width) * 100,
    top: (rect.y / poster.height) * 100,
    width: (rect.width / poster.width) * 100,
    height: (rect.height / poster.height) * 100
  };
}

export function marketingCampaignHotspotStyle(
  rect: MarketingCampaignHotspot,
  poster: { width: number; height: number }
) {
  const box = marketingCampaignHotspotPercents(rect, poster);
  return {
    left: `${box.left}%`,
    top: `${box.top}%`,
    width: `${box.width}%`,
    height: `${box.height}%`
  };
}

/** App entry. Only the five campaign params are copied. */
export function marketingCampaignWebAppHref(search: string | URLSearchParams = ""): string {
  return generalWebAppHref(search);
}

/** Official App Store listing. The five campaign params stay query fields. */
export function marketingCampaignAppStoreHref(search: string | URLSearchParams = ""): string {
  return withStoreCampaign(MARKETING_CAMPAIGN_APP_STORE_URL, search);
}

/** Official Play listing for org.anynanny.app. The five campaign params use referrer. */
export function marketingCampaignPlayHref(search: string | URLSearchParams = ""): string {
  return withStoreCampaign(MARKETING_CAMPAIGN_PLAY_URL, search);
}
