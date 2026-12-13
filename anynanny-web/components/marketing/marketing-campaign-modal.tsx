"use client";

import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  marketingCampaignAppStoreHref,
  marketingCampaignDismissKey,
  marketingCampaignHotspotStyle,
  marketingCampaignPlayHref,
  marketingCampaignWebAppHref,
  selectActiveMarketingCampaign,
  type MarketingCampaign,
  type MarketingCampaignHotspot
} from "@/lib/marketing/marketing-campaign";
import styles from "./marketing-campaign-modal.module.css";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusableItems(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => {
    if (element.getAttribute("aria-hidden") === "true") return false;
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

function lockPageScroll(): () => void {
  const html = document.documentElement;
  const body = document.body;
  const previous = {
    htmlOverflow: html.style.overflow,
    bodyOverflow: body.style.overflow
  };
  html.style.overflow = "hidden";
  body.style.overflow = "hidden";
  return () => {
    html.style.overflow = previous.htmlOverflow;
    body.style.overflow = previous.bodyOverflow;
  };
}

function inertBackground(dialog: HTMLElement): () => void {
  const portal = dialog.parentElement;
  const touched: HTMLElement[] = [];
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child === portal || child.contains(dialog)) continue;
    if (child.hasAttribute("inert")) continue;
    child.setAttribute("inert", "");
    child.setAttribute("data-campaign-modal-inert", "");
    touched.push(child);
  }
  return () => {
    for (const element of touched) {
      element.removeAttribute("inert");
      element.removeAttribute("data-campaign-modal-inert");
    }
  };
}

export function MarketingCampaignModal({ campaignSearch = "" }: { campaignSearch?: string }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dismissRef = useRef<() => void>(() => {});
  const campaign = open ? selectActiveMarketingCampaign(new Date()) : null;

  useLayoutEffect(() => {
    const active = selectActiveMarketingCampaign(new Date());
    let dismissed = false;
    if (active) {
      try {
        dismissed = window.sessionStorage.getItem(marketingCampaignDismissKey(active.id)) === "1";
      } catch {
        dismissed = false;
      }
    }
    setMounted(true);
    setOpen(Boolean(active) && !dismissed);
  }, []);

  dismissRef.current = () => {
    const active = selectActiveMarketingCampaign(new Date());
    if (active) {
      try {
        window.sessionStorage.setItem(marketingCampaignDismissKey(active.id), "1");
      } catch {
        /* Private mode can reject session storage. The card still closes. */
      }
    }
    setOpen(false);
  };

  useLayoutEffect(() => {
    if (!campaign) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const releaseScroll = lockPageScroll();
    const releaseInert = inertBackground(dialog);
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusableItems(dialog);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialog.contains(active instanceof Node ? active : null)) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (active === last || !dialog.contains(active instanceof Node ? active : null)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      releaseInert();
      releaseScroll();
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [campaign]);

  if (!mounted || !campaign) return null;

  const poster = { width: campaign.posterWidth, height: campaign.posterHeight };
  const frameStyle = {
    width: `min(90vw, calc(90dvh * ${campaign.posterWidth} / ${campaign.posterHeight}))`
  };

  const overlay = (
    <div className={styles.backdrop} data-marketing-campaign-backdrop="">
      <div
        className={styles.card}
        style={frameStyle}
        role="dialog"
        aria-modal="true"
        aria-label={campaign.dialogLabel}
        data-marketing-campaign-modal={campaign.id}
        data-campaign={campaign.id}
        ref={dialogRef}
      >
        <button
          type="button"
          className={styles.close}
          aria-label={campaign.closeLabel}
          onClick={() => dismissRef.current()}
          ref={closeRef}
        >
          <X aria-hidden="true" size={22} strokeWidth={2.6} />
        </button>
        <div className={styles.scroller} data-campaign-scroller="">
          <div className={styles.poster}>
            <img
              className={styles.posterImage}
              src={campaign.posterSrc}
              alt={campaign.posterAlt}
              width={campaign.posterWidth}
              height={campaign.posterHeight}
              style={{ aspectRatio: `${campaign.posterWidth} / ${campaign.posterHeight}` }}
              decoding="async"
              fetchPriority="high"
              draggable={false}
            />
            <CampaignHotspot
              campaign={campaign}
              rect={campaign.hotspots.appStore}
              poster={poster}
              href={marketingCampaignAppStoreHref(campaignSearch)}
              label={campaign.appStoreLabel}
              className={styles.storeHotspot}
              external
              hotspot="app-store"
            />
            <CampaignHotspot
              campaign={campaign}
              rect={campaign.hotspots.play}
              poster={poster}
              href={marketingCampaignPlayHref(campaignSearch)}
              label={campaign.playLabel}
              className={styles.storeHotspot}
              external
              hotspot="google-play"
            />
            <CampaignHotspot
              campaign={campaign}
              rect={campaign.hotspots.webApp}
              poster={poster}
              href={marketingCampaignWebAppHref(campaignSearch)}
              label={campaign.webAppLabel}
              className={styles.webAppHotspot}
              hotspot="web-app"
            />
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}

function CampaignHotspot({
  campaign,
  rect,
  poster,
  href,
  label,
  className,
  external = false,
  hotspot
}: {
  campaign: MarketingCampaign;
  rect: MarketingCampaignHotspot;
  poster: { width: number; height: number };
  href: string;
  label: string;
  className: string;
  external?: boolean;
  hotspot: string;
}) {
  return (
    <a
      className={`${styles.hotspot} ${className}`}
      href={href}
      aria-label={label}
      data-campaign={campaign.id}
      data-hotspot={hotspot}
      style={marketingCampaignHotspotStyle(rect, poster)}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    />
  );
}
