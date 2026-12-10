"use client";

import { useEffect, useRef, useState } from "react";
import {
  applyVirtualSeek,
  DEMO_PACE_MARKS_FRESH,
  demoPlanKey,
  planDemoBeat,
  type DemoPaceMark,
  type DemoPaceMarks
} from "@/lib/demo/shell/shift-plan";
import type { InteractiveDemoModel } from "@/lib/demo/shell/parent-flow";
import type { DemoState } from "@/lib/demo/simulation/types";

/**
 * Plays one automatic step at a time.
 * `performance.now` only measures a reading pause or interpolates the virtual clock.
 * It does not decide booking, payment, or rating transitions.
 */
export function useDemoClock(model: InteractiveDemoModel, setModel: (next: InteractiveDemoModel) => void) {
  const modelRef = useRef(model);
  modelRef.current = model;
  const planKey = demoPlanKey(model.engine);
  const [paceEpoch, setPaceEpoch] = useState(0);
  const marks = useRef<DemoPaceMarks>({ ...DEMO_PACE_MARKS_FRESH });
  const generationRef = useRef<number | null>(null);
  const holdMsRef = useRef(0);
  const holdStatusRef = useRef("");
  const playedRef = useRef("");

  useEffect(() => {
    const start = modelRef.current;
    const engine = start.engine;
    if (!engine) {
      marks.current = { ...DEMO_PACE_MARKS_FRESH };
      generationRef.current = null;
      holdMsRef.current = 0;
      holdStatusRef.current = "";
      playedRef.current = "";
      return;
    }
    if (generationRef.current !== engine.generation) {
      generationRef.current = engine.generation;
      marks.current = { ...DEMO_PACE_MARKS_FRESH };
      holdMsRef.current = 0;
      holdStatusRef.current = "";
      playedRef.current = "";
    }
    if (engine.clock.paused) return;

    const token = `${planKey}|${paceEpoch}`;
    const statusKey = bookingKey(engine);
    if (holdMsRef.current > 0 && holdStatusRef.current !== statusKey) {
      holdMsRef.current = 0;
      holdStatusRef.current = "";
    }

    let timeout = 0;
    let frame = 0;
    let cancelled = false;
    let holding = false;
    let holdStarted = 0;
    const generation = engine.generation;

    const stillCurrent = () => {
      const current = modelRef.current.engine;
      return Boolean(current && current.generation === generation && !current.clock.paused && !cancelled);
    };

    const publish = (next: InteractiveDemoModel) => {
      modelRef.current = next;
      setModel(next);
    };

    const armHold = (wait: number, status: string) => {
      holdMsRef.current = wait;
      holdStatusRef.current = status;
      holding = true;
      holdStarted = performance.now();
      timeout = window.setTimeout(() => {
        if (!stillCurrent()) return;
        holdMsRef.current = 0;
        holdStatusRef.current = "";
        const follow = planDemoBeat(modelRef.current.engine, marks.current);
        if (follow.kind === "wait") publish({ ...modelRef.current, mobileNotice: null });
        setPaceEpoch((value) => value + 1);
      }, wait);
    };

    if (holdMsRef.current > 0) {
      armHold(holdMsRef.current, holdStatusRef.current || statusKey);
    } else if (playedRef.current === token) {
      return;
    } else {
      const plan = planDemoBeat(engine, marks.current);
      if (plan.kind === "wait") {
        playedRef.current = token;
        if (start.mobileNotice) publish({ ...start, mobileNotice: null });
        return;
      }
      if (plan.kind === "hold") {
        playedRef.current = token;
        if (start.mobileNotice !== plan.notice) publish({ ...start, mobileNotice: plan.notice });
        marks.current = seenMark(marks.current, plan.mark);
        armHold(plan.holdMs, statusKey);
      } else if (plan.kind === "flush") {
        playedRef.current = token;
        const next = applyVirtualSeek(start, engine.clock.nowMs, {
          flush: true,
          notice: plan.notice || undefined
        });
        publish(next);
        if (plan.holdMs > 0 && next.engine) {
          holdMsRef.current = plan.holdMs;
          holdStatusRef.current = bookingKey(next.engine);
        }
      } else {
        const fromMs = engine.clock.nowMs;
        const untilMs = plan.untilMs;
        const duration = Math.max(16, plan.durationRealMs);
        if (plan.notice && start.mobileNotice !== plan.notice) {
          publish({ ...start, mobileNotice: plan.notice });
        } else if (!plan.notice && start.mobileNotice) {
          publish({ ...start, mobileNotice: null });
        }
        const startedAt = performance.now();
        const tick = (now: number) => {
          if (!stillCurrent()) return;
          const progress = Math.min(1, (now - startedAt) / duration);
          const atMs = progress >= 1 ? untilMs : fromMs + (untilMs - fromMs) * progress;
          const next = applyVirtualSeek(modelRef.current, atMs, {
            flush: false,
            notice: plan.notice || undefined
          });
          publish(next);
          if (progress < 1) frame = window.requestAnimationFrame(tick);
        };
        frame = window.requestAnimationFrame(tick);
      }
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      window.cancelAnimationFrame(frame);
      if (!holding) return;
      const next = modelRef.current.engine;
      if (!next || next.generation !== generation) {
        holdMsRef.current = 0;
        holdStatusRef.current = "";
        return;
      }
      if (next.clock.paused) {
        holdMsRef.current = Math.max(0, holdMsRef.current - (performance.now() - holdStarted));
      }
    };
  }, [planKey, paceEpoch, setModel]);
}

function bookingKey(state: DemoState): string {
  return `${state.booking?.status ?? ""}|${state.booking?.paymentStatus ?? ""}`;
}

function seenMark(marks: DemoPaceMarks, mark: DemoPaceMark): DemoPaceMarks {
  if (mark === "incoming") return { ...marks, incomingSeen: true };
  if (mark === "prelude") return { ...marks, preludeSeen: true };
  return { ...marks, timerIntroSeen: true };
}
