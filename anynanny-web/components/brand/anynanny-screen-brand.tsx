import { ACTIVE_HEADER_VARIANT } from "@/lib/brand/header-variant";
import { AnyNannyAppLogo } from "@/components/brand/anynanny-app-logo";
import { AnyNannyLogo, type AnyNannyLogoVariant } from "@/components/brand/anynanny-logo";

type AnyNannyScreenBrandProps = {
  /** Wordmark size used when the active header variant is default. */
  logoVariant?: AnyNannyLogoVariant;
  decorative?: boolean;
  className?: string;
};

/**
 * Welcome, login, registration, and password screens.
 * The default variant keeps the existing wordmark. Any other variant
 * shows the configured header artwork at its native ratio.
 */
export function AnyNannyScreenBrand({
  logoVariant = "header",
  decorative = false,
  className = ""
}: AnyNannyScreenBrandProps) {
  if (ACTIVE_HEADER_VARIANT === "default") {
    return <AnyNannyLogo variant={logoVariant} decorative={decorative} className={className} />;
  }

  return (
    <AnyNannyAppLogo
      variant="shell"
      decorative={decorative}
      className={["!w-[min(100%,16.75rem)]", className].filter(Boolean).join(" ")}
    />
  );
}
