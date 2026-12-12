"use client";

import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import {
  activeSwipeFrame,
  rightEdgeOverlayStyle,
  shouldClaimHorizontalTouch,
  SWIPE_DEADZONE_PX,
  swipeOffsetPx,
  swipeReleaseAction,
  type SwipeAxis
} from "@/lib/chat/swipe-to-delete";

type SwipeToDeleteRowProps = {
  deleteLabel: string;
  snapBackSignal: number;
  onRequestDelete: () => void;
  children: ReactNode;
};

/**
 * The row follows a physical right swipe. The red gradient and trash icon stay
 * on the row's right edge, painted over the row, so a rightward drag does not
 * uncover an action on the left.
 */
export function SwipeToDeleteRow({
  deleteLabel,
  snapBackSignal,
  onRequestDelete,
  children
}: SwipeToDeleteRowProps) {
  const surfaceRef = useRef<HTMLLIElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const axisRef = useRef<SwipeAxis>("undecided");
  const suppressClickRef = useRef(false);
  const onRequestDeleteRef = useRef(onRequestDelete);
  onRequestDeleteRef.current = onRequestDelete;

  const paintOffset = useCallback((px: number, animate: boolean) => {
    const node = cardRef.current;
    if (node) {
      node.style.transition = animate ? "transform 200ms ease-out" : "none";
      node.style.transform = `translate3d(${px}px, 0, 0)`;
    }
    const overlay = overlayRef.current;
    if (!overlay) return;
    const style = rightEdgeOverlayStyle(px);
    overlay.style.transition = animate ? "width 200ms ease-out, opacity 200ms ease-out" : "none";
    overlay.style.width = `${style.widthPercent}%`;
    overlay.style.opacity = String(style.opacity);
  }, []);

  const resetTracking = useCallback(() => {
    startRef.current = null;
    axisRef.current = "undecided";
  }, []);

  useEffect(() => {
    paintOffset(0, true);
    resetTracking();
  }, [snapBackSignal, paintOffset, resetTracking]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      startRef.current = { x: touch.clientX, y: touch.clientY };
      axisRef.current = "undecided";
      suppressClickRef.current = false;
    };

    const onTouchMove = (event: TouchEvent) => {
      const start = startRef.current;
      if (!start || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const frame = activeSwipeFrame(dx, dy, axisRef.current);
      if (frame.axis === "vertical") {
        suppressClickRef.current = true;
        resetTracking();
        paintOffset(0, true);
        return;
      }
      if (shouldClaimHorizontalTouch(dx, dy, axisRef.current) && event.cancelable) {
        event.preventDefault();
      }
      axisRef.current = frame.axis;
      if (!frame.blockScroll) return;
      paintOffset(frame.offsetPx, false);
    };

    const finishTouch = (event: TouchEvent, cancelled: boolean) => {
      const start = startRef.current;
      const axis = axisRef.current;
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch ? touch.clientX - start.x : 0;
      resetTracking();
      if (!cancelled && axis === "horizontal" && swipeReleaseAction(dx) === "confirm") {
        suppressClickRef.current = true;
        paintOffset(swipeOffsetPx(dx), true);
        onRequestDeleteRef.current();
        return;
      }
      if (axis === "horizontal" && Math.abs(dx) >= SWIPE_DEADZONE_PX) {
        suppressClickRef.current = true;
      }
      paintOffset(0, true);
    };

    const onTouchEnd = (event: TouchEvent) => finishTouch(event, false);
    const onTouchCancel = (event: TouchEvent) => finishTouch(event, true);

    surface.addEventListener("touchstart", onTouchStart, { passive: true });
    surface.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
    surface.addEventListener("touchend", onTouchEnd);
    surface.addEventListener("touchcancel", onTouchCancel);
    return () => {
      surface.removeEventListener("touchstart", onTouchStart);
      surface.removeEventListener("touchmove", onTouchMove, { capture: true });
      surface.removeEventListener("touchend", onTouchEnd);
      surface.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [paintOffset, resetTracking]);

  const onPointerDown = (event: PointerEvent<HTMLLIElement>) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    startRef.current = { x: event.clientX, y: event.clientY };
    axisRef.current = "undecided";
    suppressClickRef.current = false;
  };

  const onPointerMove = (event: PointerEvent<HTMLLIElement>) => {
    if (event.pointerType === "touch") return;
    const start = startRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const frame = activeSwipeFrame(dx, dy, axisRef.current);
    if (frame.axis === "vertical") {
      resetTracking();
      paintOffset(0, true);
      return;
    }
    axisRef.current = frame.axis;
    if (!frame.blockScroll) return;
    paintOffset(frame.offsetPx, false);
  };

  const endPointer = (event: PointerEvent<HTMLLIElement>, cancelled: boolean) => {
    if (event.pointerType === "touch") return;
    const start = startRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const axis = axisRef.current;
    resetTracking();
    if (!cancelled && axis === "horizontal" && swipeReleaseAction(dx) === "confirm") {
      suppressClickRef.current = true;
      paintOffset(swipeOffsetPx(dx), true);
      onRequestDeleteRef.current();
      return;
    }
    if (axis === "horizontal" && Math.abs(dx) >= SWIPE_DEADZONE_PX) {
      suppressClickRef.current = true;
    }
    paintOffset(0, true);
  };

  return (
    <li
      ref={surfaceRef}
      className="relative overflow-hidden rounded-2xl"
      style={{ touchAction: "pan-y" }}
      data-swipe-delete-row=""
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => endPointer(event, false)}
      onPointerCancel={(event) => endPointer(event, true)}
      onClickCapture={(event) => {
        if (!suppressClickRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        suppressClickRef.current = false;
      }}
    >
      <div ref={cardRef} className="group relative z-10">
        {children}
        <button
          type="button"
          aria-label={deleteLabel}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onRequestDelete();
          }}
          className="pointer-events-none absolute right-1 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-rose-700 opacity-0 transition hover:bg-rose-50 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div
        ref={overlayRef}
        className="pointer-events-none absolute inset-y-0 right-0 z-20 flex items-center justify-end overflow-hidden bg-gradient-to-l from-rose-600 via-rose-600/80 to-transparent pe-4 text-white"
        style={{ width: 0, opacity: 0 }}
        aria-hidden
      >
        <Trash2 className="h-5 w-5" />
      </div>
    </li>
  );
}
