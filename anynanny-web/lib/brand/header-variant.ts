/**
 * Header artwork switch for the app shell and marketing header.
 *
 * Both files are 2172×724. Set ACTIVE_HEADER_VARIANT to "default"
 * to restore the original header. Holiday changes are manual — there is
 * no calendar schedule.
 */

export const HEADER_VARIANTS = {
  default: "/brand/לוגו AnyNanny עם מטפלת מחייכת.png",
  hanukkah: "/brand/header-hanukkah.png"
} as const;

export type HeaderVariant = keyof typeof HEADER_VARIANTS;

export const ACTIVE_HEADER_VARIANT: HeaderVariant = "hanukkah";

export const HEADER_IMAGE_WIDTH = 2172;
export const HEADER_IMAGE_HEIGHT = 724;
export const HEADER_IMAGE_ASPECT_RATIO = "2172 / 724";

export function headerVariantSrc(variant: HeaderVariant = ACTIVE_HEADER_VARIANT): string {
  return encodeURI(HEADER_VARIANTS[variant]);
}
