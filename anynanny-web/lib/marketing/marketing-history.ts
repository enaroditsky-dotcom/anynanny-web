import { classifySitePath, normalizeSitePathname } from "@/lib/hosts/site-classifier";

export const MARKETING_HISTORY_KEY = "anynanny.marketing.history";

/** Homepage and marketing-site routes. Application and auth paths are excluded. */
export function isInternalMarketingHistoryPath(pathname: string): boolean {
  const path = normalizeSitePathname(pathname);
  if (path === "/") return true;
  return classifySitePath(path) === "marketing";
}

export function rememberMarketingHistory(stack: readonly string[], pathname: string): string[] {
  const path = normalizeSitePathname(pathname);
  if (!isInternalMarketingHistoryPath(path)) return [...stack];
  if (stack[stack.length - 1] === path) return [...stack];
  return [...stack, path].slice(-40);
}

export function marketingHistoryAfterBack(stack: readonly string[], currentPath: string): string[] {
  const current = normalizeSitePathname(currentPath);
  const next = [...stack];
  if (next[next.length - 1] === current) next.pop();
  return next;
}

/** `history` uses the browser back stack. `home` is the fallback when that page is not an internal marketing page. */
export function marketingBackTarget(stack: readonly string[], currentPath: string): "history" | "home" {
  const remaining = marketingHistoryAfterBack(stack, currentPath);
  const previous = remaining[remaining.length - 1];
  if (previous && isInternalMarketingHistoryPath(previous)) return "history";
  return "home";
}
