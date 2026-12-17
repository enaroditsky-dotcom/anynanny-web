import { toAppEntryHref } from "@/lib/hosts/app-entry";
import { appLandingSignupHref } from "@/lib/marketing/app-landing";
import {
  generalIosStoreHref,
  generalPlayStoreHref,
  generalWebAppHref
} from "@/lib/marketing/general-acquisition";
import { readStudentJobsUtm } from "@/lib/marketing/student-jobs";

export type ContentCtaAction =
  | "app"
  | "parent-search"
  | "sitter-signup"
  | "profile-boost"
  | "availability"
  | "shifts"
  | "wallet"
  | "demo";

export type MarketingContentLinks = Record<ContentCtaAction, string> & {
  appStore: string;
  play: string;
};

const APP_PATHS: Partial<Record<ContentCtaAction, string>> = {
  "profile-boost": "/sitter/profile-boost",
  availability: "/sitter/availability",
  shifts: "/sitter/shifts",
  wallet: "/sitter/wallet"
};

function withCampaign(href: string, search: string | URLSearchParams): string {
  const utm = readStudentJobsUtm(search);
  const qs = utm.toString();
  if (!qs) return href;
  if (href.startsWith("http://") || href.startsWith("https://")) {
    const url = new URL(href);
    utm.forEach((value, key) => url.searchParams.set(key, value));
    return url.toString();
  }
  return `${href}${href.includes("?") ? "&" : "?"}${qs}`;
}

/** Verified marketing destinations. Search stays on the app entry. Deep links keep the five UTM params. */
export function buildMarketingContentLinks(search: string | URLSearchParams = ""): MarketingContentLinks {
  const appEntry = generalWebAppHref(search);
  return {
    app: appEntry,
    "parent-search": appEntry,
    "sitter-signup": appLandingSignupHref("sitter", search),
    "profile-boost": withCampaign(toAppEntryHref(APP_PATHS["profile-boost"]!), search),
    availability: withCampaign(toAppEntryHref(APP_PATHS.availability!), search),
    shifts: withCampaign(toAppEntryHref(APP_PATHS.shifts!), search),
    wallet: withCampaign(toAppEntryHref(APP_PATHS.wallet!), search),
    demo: "#anynanny-demo",
    appStore: generalIosStoreHref(search),
    play: generalPlayStoreHref(search)
  };
}

export function contentCtaName(action: ContentCtaAction): string {
  if (action === "app") return "web-app";
  return action;
}
