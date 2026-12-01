"use client";

import { useLayoutEffect, useRef } from "react";

const SPEAKING_NANNY_SRC = `/brand/${encodeURIComponent("BROADCAST NANNY.png")}`;

const CLEAR_SELECTOR = [
  "button",
  '[data-testid="demo-rating-panel"]',
  '[data-testid="demo-payment-panel"]',
  '[data-testid="demo-sitter-rating-panel"]',
  '[data-testid="demo-greeting"]'
].join(",");

/** Keeps the guide near the middle of the screen, clear of controls, the header, and the lower navigation. */
function placeGuide(node: HTMLElement) {
  const header = document.querySelector("header")?.getBoundingClientRect();
  const nav = document.querySelector('[data-testid="demo-bottom-nav"]')?.getBoundingClientRect();
  const bandTop = (header?.bottom ?? 84) + 12;
  const bandBottom = (nav?.top ?? window.innerHeight - 96) - 12;
  node.style.marginBottom = "0px";
  const height = node.getBoundingClientRect().height;
  const naturalTop = node.getBoundingClientRect().top;
  const maxTop = Math.max(bandTop, bandBottom - height);
  const blocked = [...document.querySelectorAll(CLEAR_SELECTOR)]
    .filter((element) => !element.closest("header") && !element.closest('[data-testid="demo-bottom-nav"]') && !element.closest('[data-testid="demo-control-bar"]'))
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0);
  const overlaps = (top: number) => {
    const bottom = top + height;
    return blocked.some((rect) => bottom > rect.top - 16 && top < rect.bottom + 16);
  };
  const center = Math.min(Math.max((bandTop + bandBottom) / 2 - height / 2, bandTop), maxTop);
  let best = center;
  if (overlaps(center)) {
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let top = bandTop; top <= maxTop; top += 8) {
      if (overlaps(top)) continue;
      const distance = Math.abs(top - center);
      if (distance < bestDistance) {
        best = top;
        bestDistance = distance;
      }
    }
  }
  node.style.marginBottom = `${Math.max(0, Math.round(naturalTop - best))}px`;
}

/** Shared guide for both demo roles. The clock still decides when the text appears. */
export function DemoGuideBubble({ message }: { message: string }) {
  const guideRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = guideRef.current;
    if (!node) return;
    const place = () => placeGuide(node);
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [message]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 flex items-end justify-center px-3 pb-2"
      style={{
        top: "calc(5.45rem + env(safe-area-inset-top, 0px))",
        bottom: "calc(5.6rem + env(safe-area-inset-bottom, 0px))"
      }}
    >
      <div
        ref={guideRef}
        key={message}
        role="status"
        data-testid="demo-mobile-notice"
        dir="rtl"
        className="flex max-w-full items-start gap-1"
      >
        <img
          src={SPEAKING_NANNY_SRC}
          alt=""
          aria-hidden
          draggable={false}
          className="h-[7.25rem] w-auto max-w-[7.5rem] shrink-0 object-contain"
        />
        <div className="demo-guide-in relative min-w-0 max-w-[16.5rem] rounded-[1.35rem] border border-[#001F3F]/15 bg-white px-4 py-3 text-[#001F3F] shadow-[0_10px_28px_-16px_rgba(0,31,63,0.45)] sm:max-w-sm sm:px-5 sm:py-3.5">
          <p className="text-[22px] font-bold leading-snug sm:text-2xl">{message}</p>
          <span
            aria-hidden
            className="absolute top-[2.35rem] -right-[9px] h-0 w-0 border-y-[8px] border-l-[10px] border-y-transparent border-l-white"
          />
          <span
            aria-hidden
            className="absolute top-[2.27rem] -right-[11px] -z-[1] h-0 w-0 border-y-[9px] border-l-[11px] border-y-transparent border-l-[#001F3F]/15"
          />
        </div>
      </div>
      <style>{`
        .demo-guide-in { animation: demoGuideIn 180ms ease-out; }
        @keyframes demoGuideIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .demo-guide-in { animation: none; }
        }
      `}</style>
    </div>
  );
}
