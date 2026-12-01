const FALLBACK_EXIT_PATH = "/";

/**
 * Same-origin exit path. External, protocol-relative, and traversal targets
 * fall back to the site root. Query strings stay on the same path.
 */
export function resolveDemoExitPath(candidate: string | null | undefined): string {
  if (typeof candidate !== "string") return FALLBACK_EXIT_PATH;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 300) return FALLBACK_EXIT_PATH;

  let value = trimmed;
  try {
    value = decodeURIComponent(trimmed);
  } catch {
    return FALLBACK_EXIT_PATH;
  }

  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return FALLBACK_EXIT_PATH;
  if (value.includes("\\") || value.includes("://") || value.includes("@")) return FALLBACK_EXIT_PATH;
  if (/[\u0000-\u001F\u007F]/.test(value)) return FALLBACK_EXIT_PATH;
  if (value.includes("..")) return FALLBACK_EXIT_PATH;

  const hashAt = value.indexOf("#");
  if (hashAt >= 0) value = value.slice(0, hashAt);
  if (!value.startsWith("/") || value.startsWith("//")) return FALLBACK_EXIT_PATH;
  const pathOnly = value.split("?")[0] ?? value;
  if (pathOnly === "/interactive-demo" || pathOnly.startsWith("/interactive-demo/")) return FALLBACK_EXIT_PATH;
  return value || FALLBACK_EXIT_PATH;
}
