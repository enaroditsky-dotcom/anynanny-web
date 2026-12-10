import { resolveDemoExitPath } from "./exit-path";

export const INTERACTIVE_DEMO_ENTRY_PATH = "/interactive-demo";
export const INTERACTIVE_DEMO_ENTRY_LABEL = "🎬 לנסות דמו";
/** Application drawer only. The marketing drawer keeps the clapperboard in its label. */
export const INTERACTIVE_DEMO_APP_DRAWER_LABEL = "לנסות דמו";

/** Same-origin demo entry. The return path is validated before it is stored. */
export function interactiveDemoEntryHref(returnPath: string | null | undefined): string {
  const from = resolveDemoExitPath(returnPath);
  return `${INTERACTIVE_DEMO_ENTRY_PATH}?from=${encodeURIComponent(from)}`;
}
