"use client";

import { useEffect, useState, type Ref } from "react";
import { Menu } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { AnyNannyAppLogo } from "@/components/brand/anynanny-app-logo";
import { APP_SIDE_DRAWER_ID } from "@/lib/navigation/app-side-drawer";

/** Leaves equal gutters so the centered logo clears both 44px controls. */
const LOGO_SLOT_CLASS = "w-[min(14.3375rem,calc(100%-7.5rem))]";
const CONTROL_CLASS =
  "absolute top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#001F3F] transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001F3F]";
type AppShellHeaderProps = {
  showMenu?: boolean;
  menuExpanded?: boolean;
  onOpenMenu?: () => void;
  menuButtonRef?: Ref<HTMLButtonElement>;
};

export function AppShellHeader({
  showMenu = false,
  menuExpanded = false,
  onOpenMenu,
  menuButtonRef
}: AppShellHeaderProps) {
  const { isLoading } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  /** מניעת הידרציה שגויה מול השרת */
  const showUi = mounted && !isLoading;
  const showMenuButton = showMenu && Boolean(onOpenMenu);
  const logo = (
    <AnyNannyAppLogo
      variant="shell"
      decorative={showMenuButton}
      className={showMenuButton ? "!w-full !max-w-full" : ""}
    />
  );

  return (
    <header className="z-40 w-full shrink-0 border-b border-navy-header/10 bg-white pt-[env(safe-area-inset-top,0px)] shadow-[0_4px_16px_rgba(15,23,42,0.06)]">
      <div className="relative flex h-[5.2rem] items-center justify-center px-2" dir="ltr">
        {showUi ? (
          <div className={showMenuButton ? LOGO_SLOT_CLASS : undefined}>{logo}</div>
        ) : showMenuButton ? (
          <div
            className={`${LOGO_SLOT_CLASS} animate-pulse rounded bg-slate-100`}
            style={{ aspectRatio: "2172 / 724" }}
          />
        ) : (
          <div
            className="w-[14.3375rem] max-w-[calc(100vw-1.5rem)] animate-pulse rounded bg-slate-100"
            style={{ aspectRatio: "2172 / 724" }}
          />
        )}
        {showMenuButton ? (
          <button
            ref={menuButtonRef}
            type="button"
            className={`${CONTROL_CLASS} right-2`}
            aria-label="תפריט"
            aria-haspopup="dialog"
            aria-expanded={menuExpanded}
            aria-controls={APP_SIDE_DRAWER_ID}
            onClick={() => onOpenMenu?.()}
          >
            <Menu className="h-6 w-6" aria-hidden />
          </button>
        ) : null}
      </div>
    </header>
  );
}
