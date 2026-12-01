import { classifySitePath } from "@/lib/hosts/site-classifier";
import { appLandingSignupHref } from "@/lib/marketing/app-landing";
import { parentsLandingSignupHref } from "@/lib/marketing/parents-landing";
import { resolveDemoExitPath } from "./exit-path";

export const DEMO_PARENT_SEARCH_CTA = "התחילו לחפש בייביסיטרית";
export const DEMO_SITTER_JOIN_CTA = "הצטרפי ל־AnyNanny";
export const DEMO_APPLICATION_RETURN_CTA = "חזרה לאפליקציה";

export type DemoEntrySource = "marketing" | "application";
export type DemoCtaCategory = "parent_search" | "sitter_join" | "application_return";

export type DemoCompletionCta = {
  source: DemoEntrySource;
  category: DemoCtaCategory;
  label: string;
  href: string;
};

/**
 * Marketing pages and the public site root use the marketing CTAs.
 * Application, auth, and the development drawer return to the validated entry path.
 */
export function demoEntrySource(returnPath: string | null | undefined): DemoEntrySource {
  const pathOnly = (resolveDemoExitPath(returnPath).split("?")[0] ?? "/").replace(/\/+$/, "") || "/";
  if (pathOnly === "/dev" || pathOnly.startsWith("/dev/")) return "application";
  const kind = classifySitePath(pathOnly);
  if (kind === "app" || kind === "auth") return "application";
  return "marketing";
}

/** Explicit completion link. It does not navigate by itself and does not change an account role. */
export function demoCompletionCta(input: {
  returnPath: string | null | undefined;
  role: "parent" | "sitter";
}): DemoCompletionCta {
  const source = demoEntrySource(input.returnPath);
  if (source === "application") {
    return {
      source,
      category: "application_return",
      label: DEMO_APPLICATION_RETURN_CTA,
      href: resolveDemoExitPath(input.returnPath)
    };
  }
  if (input.role === "sitter") {
    return {
      source,
      category: "sitter_join",
      label: DEMO_SITTER_JOIN_CTA,
      href: appLandingSignupHref("sitter")
    };
  }
  return {
    source,
    category: "parent_search",
    label: DEMO_PARENT_SEARCH_CTA,
    href: parentsLandingSignupHref()
  };
}
