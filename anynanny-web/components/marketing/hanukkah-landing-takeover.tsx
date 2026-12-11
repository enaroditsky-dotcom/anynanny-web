"use client";

import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  HANUKKAH_LANDING_APP_LABEL,
  HANUKKAH_LANDING_APP_STORE_LABEL,
  HANUKKAH_LANDING_APP_STORE_URL,
  HANUKKAH_LANDING_APP_URL,
  HANUKKAH_LANDING_CAMPAIGN_ID,
  HANUKKAH_LANDING_CLOSE_LABEL,
  HANUKKAH_LANDING_HOTSPOTS,
  HANUKKAH_LANDING_PLAY_LABEL,
  HANUKKAH_LANDING_PLAY_URL,
  HANUKKAH_LANDING_POSTER_ALT,
  HANUKKAH_LANDING_POSTER_HEIGHT,
  HANUKKAH_LANDING_POSTER_SRC,
  HANUKKAH_LANDING_POSTER_WIDTH,
  hanukkahLandingEventName,
  hanukkahLandingHotspotStyle,
  recordHanukkahLandingEvent
} from "@/lib/marketing/hanukkah-landing-takeover";
import styles from "./hanukkah-landing-takeover.module.css";

const DISMISS_KEY = `${HANUKKAH_LANDING_CAMPAIGN_ID}_dismissed`;

export function HanukkahLandingTakeover({ endsAt, serverNow }: { endsAt: string; serverNow: number }) {
  const [open, setOpen] = useState(true);
  const reported = useRef(false);
  const posterRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const remainingMs = Date.parse(endsAt) - serverNow;

  useLayoutEffect(() => {
    setHost(document.body);
  }, []);

  useLayoutEffect(() => {
    let dismissed = false;
    try {
      dismissed = window.sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      dismissed = false;
    }
    if (dismissed || remainingMs <= 0) setOpen(false);
  }, [remainingMs]);

  useLayoutEffect(() => {
    if (!open) return;
    const covered = document.querySelector("[data-marketing-portal]") ?? document.getElementById("marketing-home");
    if (covered) covered.setAttribute("inert", "");
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    const timer = window.setTimeout(() => setOpen(false), Math.max(0, remainingMs));
    return () => {
      if (covered) covered.removeAttribute("inert");
      root.style.overflow = previousOverflow;
      window.clearTimeout(timer);
    };
  }, [open, remainingMs]);

  useEffect(() => {
    if (!open || reported.current) return;
    reported.current = true;
    recordHanukkahLandingEvent("poster_displayed");
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !host) return;
    const poster = posterRef.current;
    const close = closeRef.current;
    if (!poster || !close) return;
    const place = () => {
      const rect = poster.getBoundingClientRect();
      const inset = 12;
      close.style.top = `${Math.max(inset, rect.top + inset)}px`;
      close.style.right = `${Math.max(inset, window.innerWidth - rect.right + inset)}px`;
    };
    place();
    const scroller = poster.closest("[data-hanukkah-takeover]");
    scroller?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      scroller?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [open, host]);

  if (!open) return null;

  function dismiss() {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* Private mode can reject session storage. The poster still closes. */
    }
    recordHanukkahLandingEvent("close");
    setOpen(false);
  }

  const overlay = (
    <div
      className={styles.takeover}
      role="dialog"
      aria-modal="true"
      aria-label="פוסטר חנוכה של AnyNanny"
      data-hanukkah-takeover={HANUKKAH_LANDING_CAMPAIGN_ID}
      data-campaign={HANUKKAH_LANDING_CAMPAIGN_ID}
    >
      <div className={styles.column}>
        <div className={styles.poster} ref={posterRef}>
          <img
            className={styles.posterImage}
            src={HANUKKAH_LANDING_POSTER_SRC}
            alt={HANUKKAH_LANDING_POSTER_ALT}
            width={HANUKKAH_LANDING_POSTER_WIDTH}
            height={HANUKKAH_LANDING_POSTER_HEIGHT}
            decoding="async"
            fetchPriority="high"
            draggable={false}
          />
          <a
            className={`${styles.hotspot} ${styles.webappHotspot}`}
            href={HANUKKAH_LANDING_APP_URL}
            aria-label={HANUKKAH_LANDING_APP_LABEL}
            data-cta={hanukkahLandingEventName("app_cta")}
            data-campaign={HANUKKAH_LANDING_CAMPAIGN_ID}
            style={hanukkahLandingHotspotStyle(HANUKKAH_LANDING_HOTSPOTS.webapp)}
            onClick={() => recordHanukkahLandingEvent("app_cta")}
          />
          <a
            className={`${styles.hotspot} ${styles.storeHotspot}`}
            href={HANUKKAH_LANDING_APP_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={HANUKKAH_LANDING_APP_STORE_LABEL}
            data-cta={hanukkahLandingEventName("app_store")}
            data-campaign={HANUKKAH_LANDING_CAMPAIGN_ID}
            style={hanukkahLandingHotspotStyle(HANUKKAH_LANDING_HOTSPOTS.appStore)}
            onClick={() => recordHanukkahLandingEvent("app_store")}
          />
          <a
            className={`${styles.hotspot} ${styles.storeHotspot}`}
            href={HANUKKAH_LANDING_PLAY_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={HANUKKAH_LANDING_PLAY_LABEL}
            data-cta={hanukkahLandingEventName("google_play")}
            data-campaign={HANUKKAH_LANDING_CAMPAIGN_ID}
            style={hanukkahLandingHotspotStyle(HANUKKAH_LANDING_HOTSPOTS.play)}
            onClick={() => recordHanukkahLandingEvent("google_play")}
          />
        </div>
      </div>
      <button
        type="button"
        className={styles.close}
        aria-label={HANUKKAH_LANDING_CLOSE_LABEL}
        data-cta={hanukkahLandingEventName("close")}
        data-campaign={HANUKKAH_LANDING_CAMPAIGN_ID}
        onClick={dismiss}
        ref={closeRef}
      >
        <X aria-hidden="true" size={22} strokeWidth={2.6} />
      </button>
    </div>
  );

  return host ? createPortal(overlay, host) : overlay;
}
