"use client";

import type { MouseEvent, ReactNode, RefObject } from "react";
import { useEffect } from "react";
import { ArrowLeft, House, Menu } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { MARKETING_TOGETHER } from "@/lib/marketing/copy";
import { storyChapterHref } from "@/lib/marketing/chapters";
import {
  MARKETING_HISTORY_KEY,
  marketingBackTarget,
  marketingHistoryAfterBack,
  rememberMarketingHistory
} from "@/lib/marketing/marketing-history";
import { MARKETING_SITE_NAV_ID } from "@/lib/marketing/site-nav";
import { storyAccountHref, type StoryAccountAction } from "@/lib/marketing/story-entry";
import { ANYNANNY_APP_LOGO_SRC } from "@/components/brand/anynanny-app-logo";
import { AnyNannyLogo } from "@/components/brand/anynanny-logo";
import { ACTIVE_HEADER_VARIANT, HEADER_IMAGE_HEIGHT, HEADER_IMAGE_WIDTH } from "@/lib/brand/header-variant";
import styles from "./marketing-home.module.css";

export function MarketingAccountChoices({
  action,
  campaignSearch = "",
  id
}: {
  action: StoryAccountAction;
  campaignSearch?: string;
  id?: string;
}) {
  return (
    <div className={styles.roleChoices} id={id}>
      <a href={storyAccountHref(action, "parent", campaignSearch)} data-press="">הורים</a>
      <a href={storyAccountHref(action, "sitter", campaignSearch)} data-press="">בייביסיטר</a>
    </div>
  );
}

export function MarketingHeader({
  navOpen,
  onToggleNav,
  menuButtonRef,
  onHome,
  homeHref = storyChapterHref("home"),
  loginHref,
  headerClassName,
  storeBadges,
  contentLayout = false
}: {
  navOpen: boolean;
  onToggleNav: () => void;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  onHome: () => void;
  homeHref?: string;
  loginHref: string;
  headerClassName?: string;
  storeBadges?: ReactNode;
  contentLayout?: boolean;
}) {
  const pathname = usePathname() || "/";
  const router = useRouter();

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(MARKETING_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      const stack = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
      const next = rememberMarketingHistory(stack, pathname);
      if (next.join("\n") !== stack.join("\n")) {
        sessionStorage.setItem(MARKETING_HISTORY_KEY, JSON.stringify(next));
      }
    } catch {
      // Private browsing can block session storage. Back then falls through to the homepage.
    }
  }, [pathname]);

  function onBack(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    try {
      const raw = sessionStorage.getItem(MARKETING_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      const stack = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
      const target = marketingBackTarget(stack, pathname);
      sessionStorage.setItem(MARKETING_HISTORY_KEY, JSON.stringify(marketingHistoryAfterBack(stack, pathname)));
      if (target === "history" && window.history.length > 1) {
        window.history.back();
        return;
      }
    } catch {
      // Fall through to the marketing homepage.
    }
    router.push(homeHref);
  }

  if (contentLayout) {
    return (
      <header className={[styles.header, styles.headerContent].filter(Boolean).join(" ")} data-marketing-header>
        <div className={styles.contentHeaderBar}>
          <div className={styles.contentHeaderNav}>
            <button
              type="button"
              className={`${styles.contentHeaderButton} ${styles.contentHeaderBack}`}
              onClick={onBack}
              data-press=""
            >
              <ArrowLeft aria-hidden className={styles.contentBackIcon} />
              <span>לדף הקודם</span>
            </button>
            <a
              href={homeHref}
              className={`${styles.contentHeaderButton} ${styles.contentHeaderHome}`}
              aria-label="חזרה לדף הבית"
              title="חזרה לדף הבית"
              data-press=""
            >
              <House aria-hidden className={styles.contentHomeIcon} />
            </a>
          </div>
          <p className={styles.contentHeaderSlogan}>
            <span className={styles.headerSloganText}>פשוט למצוא זמן לחיים!</span>
          </p>
          <a href={loginHref} className={`${styles.contentHeaderButton} ${styles.contentHeaderApp}`} data-press="">
            <span>{MARKETING_TOGETHER.loginLabel}</span>
          </a>
          <button
            ref={menuButtonRef}
            type="button"
            className={`${styles.menuButton} ${styles.contentMenuButton}`}
            aria-label="תפריט האתר"
            aria-expanded={navOpen}
            aria-controls={MARKETING_SITE_NAV_ID}
            onClick={onToggleNav}
          >
            <Menu aria-hidden className={styles.menuButtonIcon} />
            <span className={styles.contentMenuLabel}>תפריט</span>
          </button>
        </div>
      </header>
    );
  }

  return (
    <header
      className={[styles.header, headerClassName, storeBadges ? styles.headerWithStores : ""]
        .filter(Boolean)
        .join(" ")}
      data-marketing-header
    >
      <div className={styles.headerInner}>
        <a
          href={homeHref}
          className={styles.headerBrand}
          data-header-variant={ACTIVE_HEADER_VARIANT}
          onClick={(event) => {
            event.preventDefault();
            onHome();
          }}
        >
          <AnyNannyLogo variant="header" />
          <span
            className={[styles.headerLockup, ACTIVE_HEADER_VARIANT === "hanukkah" ? styles.headerLockupFull : ""]
              .filter(Boolean)
              .join(" ")}
          >
            <img
              src={ANYNANNY_APP_LOGO_SRC}
              alt="AnyNanny"
              width={HEADER_IMAGE_WIDTH}
              height={HEADER_IMAGE_HEIGHT}
              draggable={false}
            />
          </span>
        </a>

        <div className={styles.headerActions}>
          <a href={loginHref} className={styles.accountButton}>
            <span className={styles.headerControlFace}>{MARKETING_TOGETHER.loginLabel}</span>
          </a>
          <button
            ref={menuButtonRef}
            type="button"
            className={styles.menuButton}
            aria-label="תפריט האתר"
            aria-expanded={navOpen}
            aria-controls={MARKETING_SITE_NAV_ID}
            onClick={onToggleNav}
          >
            <span className={styles.headerControlFace}>
              <Menu aria-hidden className={styles.menuButtonIcon} />
              <span>תפריט</span>
            </span>
          </button>
        </div>
      </div>
      <p className={styles.headerSlogan}>
        <span className={styles.headerSloganMotion}>
          <span className={styles.headerSloganText}>פשוט למצוא זמן לחיים!</span>
        </span>
        {storeBadges ? <span className={styles.headerStoreBadges}>{storeBadges}</span> : null}
      </p>
    </header>
  );
}
