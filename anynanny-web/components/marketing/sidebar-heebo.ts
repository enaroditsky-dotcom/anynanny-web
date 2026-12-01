import localFont from "next/font/local";

/**
 * Heebo for the marketing sidebar only.
 * Apply `className` and `variable` on the sidebar root — do not attach to <html> or <body>.
 *
 * Self-hosted copy of the official google/fonts file ofl/heebo/Heebo[wght].ttf.
 * License: SIL Open Font License 1.1 (./fonts/OFL.txt). The wght axis is 100–900,
 * so weights 400, 700, 800, and 900 stay available in Hebrew and Latin.
 */
export const sidebarHeebo = localFont({
  src: "./fonts/Heebo-wght.ttf",
  weight: "100 900",
  display: "swap",
  variable: "--font-sidebar-heebo",
  fallback: ["Arial", "sans-serif"],
  adjustFontFallback: "Arial"
});
