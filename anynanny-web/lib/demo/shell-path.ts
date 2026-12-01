const INTERACTIVE_DEMO_PATH = "/interactive-demo";

/** Internal request marker. Middleware is the only writer. */
export const INTERACTIVE_DEMO_REQUEST_HEADER = "x-anynanny-interactive-demo";

/**
 * True only for the public interactive demo route.
 * Fail closed: missing or unrelated paths keep production providers mounted.
 */
export function isInteractiveDemoPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const noHash = pathname.split("#")[0] ?? "";
  const pathOnly = (noHash.split("?")[0] ?? "").trim();
  if (!pathOnly.startsWith("/")) return false;
  const collapsed = pathOnly.replace(/\/{2,}/g, "/");
  const trimmed = collapsed.length > 1 && collapsed.endsWith("/") ? collapsed.slice(0, -1) : collapsed;
  return trimmed === INTERACTIVE_DEMO_PATH || trimmed.startsWith(`${INTERACTIVE_DEMO_PATH}/`);
}

/**
 * Drops any client-supplied demo marker, then sets it only for the demo path.
 * Unknown and non-demo paths stay unmarked.
 */
export function headersForDemoIsolation(incoming: Headers, pathname: string | null | undefined): Headers {
  const headers = new Headers(incoming);
  headers.delete(INTERACTIVE_DEMO_REQUEST_HEADER);
  if (isInteractiveDemoPath(pathname)) headers.set(INTERACTIVE_DEMO_REQUEST_HEADER, "1");
  return headers;
}

/**
 * A known pathname always wins, including client navigations into and out of the demo.
 * The middleware marker is used only when the pathname is not available yet.
 */
export function shouldIsolateInteractiveDemo(
  pathname: string | null | undefined,
  serverDemoRequest: boolean
): boolean {
  if (pathname) return isInteractiveDemoPath(pathname);
  return serverDemoRequest;
}
