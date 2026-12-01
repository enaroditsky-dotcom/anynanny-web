"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Calendar, CalendarRange, ClipboardList, History, Menu, MessageCircle, Wallet, Zap } from "lucide-react";
import { AnyNannyAppLogo } from "@/components/brand/anynanny-app-logo";
import { DemoControlBar } from "@/components/demo/demo-control-bar";
import type { DemoRole } from "@/lib/demo/simulation/types";

const DEMO_ONLY_HINT = "בהדגמה הכפתור הזה להמחשה בלבד.";
const LOGO_SLOT_CLASS = "w-[min(14.3375rem,calc(100%-7.5rem))]";
const CONTROL_CLASS =
  "absolute top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#001F3F] transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001F3F]";
const LOGO_HOME_CLASS =
  "inline-flex max-w-full items-center justify-center rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001F3F]";
const BOTTOM_NAV_SURFACE =
  "fixed bottom-0 left-0 right-0 z-50 w-full border-t border-slate-200/80 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_-12px_rgba(15,23,42,0.12)] backdrop-blur-sm";

type DemoShellChromeProps = {
  role: DemoRole | null;
  showNav: boolean;
  paused: boolean;
  scenarioActive: boolean;
  onHome: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onRoles: () => void;
  onExit: () => void;
};

export function DemoShellChrome({
  role,
  showNav,
  paused,
  scenarioActive,
  onHome,
  onPause,
  onResume,
  onRestart,
  onRoles,
  onExit
}: DemoShellChromeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hint) return;
    const timeout = window.setTimeout(() => setHint(null), 1200);
    return () => window.clearTimeout(timeout);
  }, [hint]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function pressNav(id: string) {
    setPressed(id);
    setMenuOpen(false);
    setHint(DEMO_ONLY_HINT);
  }

  return (
    <div ref={rootRef} className="relative">
      <header className="z-40 w-full shrink-0 border-b border-[#001F3F]/10 bg-white pt-[env(safe-area-inset-top,0px)] shadow-[0_4px_16px_rgba(15,23,42,0.06)]">
        <div className="relative flex h-[5.2rem] items-center justify-center px-2" dir="ltr">
          <button
            type="button"
            data-testid="demo-header-home"
            aria-label="בית"
            aria-current="page"
            className={`${LOGO_HOME_CLASS} ${LOGO_SLOT_CLASS}`}
            onClick={() => {
              setMenuOpen(false);
              setHint(null);
              onHome();
            }}
          >
            <AnyNannyAppLogo variant="shell" decorative className="!w-full !max-w-full" />
          </button>
          <button
            type="button"
            data-testid="demo-header-menu"
            aria-label="תפריט"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className={`${CONTROL_CLASS} right-2`}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Menu className="h-6 w-6" aria-hidden />
          </button>
        </div>
      </header>
      {menuOpen ? (
        <div className="fixed right-3 top-[calc(5.4rem+env(safe-area-inset-top,0px))] z-[60]">
          <DemoControlBar
            paused={paused}
            scenarioActive={scenarioActive}
            onPause={onPause}
            onResume={onResume}
            onRestart={() => {
              setMenuOpen(false);
              onRestart();
            }}
            onRoles={() => {
              setMenuOpen(false);
              onRoles();
            }}
            onExit={onExit}
            onClose={() => setMenuOpen(false)}
          />
        </div>
      ) : null}
      {hint ? (
        <p
          role="status"
          data-testid="demo-shell-hint"
          className="pointer-events-none fixed inset-x-0 bottom-[5.6rem] z-[60] mx-auto w-fit max-w-[18rem] rounded-full bg-[#001F3F] px-3 py-1.5 text-center text-xs font-semibold text-white shadow-md"
        >
          {hint}
        </p>
      ) : null}
      {showNav && role ? (
        <nav aria-label="ניווט ראשי" data-testid="demo-bottom-nav" className={BOTTOM_NAV_SURFACE}>
          <div className="mx-auto grid w-full max-w-md grid-cols-5 items-end gap-0.5" dir="ltr">
            {role === "parent" ? <ParentNav pressed={pressed} onPress={pressNav} /> : <SitterNav pressed={pressed} onPress={pressNav} />}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

function ParentNav({ pressed, onPress }: { pressed: string | null; onPress: (id: string) => void }) {
  return (
    <>
      <NavButton id="wallet" label="ארנק" pressed={pressed} onPress={onPress} icon={<Wallet className="h-[26px] w-[26px]" aria-hidden />} />
      <NavButton id="calendar" label="יומן" pressed={pressed} onPress={onPress} icon={<Calendar className="h-[26px] w-[26px]" aria-hidden />} />
      <button
        type="button"
        data-testid="demo-nav-now"
        aria-label="AnyNanny Now"
        className="group relative z-10 -mt-7 flex w-full flex-col items-center justify-end gap-1 outline-none active:scale-[0.96]"
        onClick={() => onPress("now")}
      >
        <span className="relative flex h-[3.85rem] w-[3.85rem] items-center justify-center rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-[0_10px_24px_-4px_rgba(16,185,129,0.55),0_4px_10px_-2px_rgba(5,150,105,0.45)] ring-[3px] ring-white">
          <span className="pointer-events-none absolute inset-[3px] rounded-full bg-gradient-to-b from-white/25 to-transparent" aria-hidden />
          <span className="relative flex flex-col items-center justify-center leading-none">
            <Zap className="mb-0.5 h-3.5 w-3.5 fill-white text-white" aria-hidden />
            <span className="text-[13px] font-black tracking-wide" dir="ltr">
              AN
            </span>
          </span>
        </span>
        <span className="max-w-[5.5rem] text-center text-[11px] font-bold leading-tight text-[#001F3F]/80">AnyNanny Now</span>
      </button>
      <NavButton id="messages" label="הודעות" pressed={pressed} onPress={onPress} icon={<MessageCircle className="h-[26px] w-[26px]" aria-hidden />} />
      <NavButton id="history" label="היסטוריה" pressed={pressed} onPress={onPress} icon={<History className="h-[26px] w-[26px]" aria-hidden />} />
    </>
  );
}

function SitterNav({ pressed, onPress }: { pressed: string | null; onPress: (id: string) => void }) {
  return (
    <>
      <NavButton id="wallet" label="ארנק" pressed={pressed} onPress={onPress} icon={<Wallet className="h-[26px] w-[26px]" aria-hidden />} />
      <NavButton id="calendar" label="יומן עבודה" pressed={pressed} onPress={onPress} icon={<CalendarRange className="h-[26px] w-[26px]" aria-hidden />} />
      <button
        type="button"
        data-testid="demo-nav-surprises"
        aria-label="הפתעות"
        className="relative z-10 -mt-7 flex w-full flex-col items-center justify-end gap-1 active:scale-[0.96]"
        onClick={() => onPress("surprises")}
      >
        <SurprisesMark />
        <span className="max-w-[5.5rem] text-center text-[11px] font-bold leading-tight text-[#001F3F]/80">הפתעות</span>
      </button>
      <NavButton id="messages" label="הודעות" pressed={pressed} onPress={onPress} icon={<MessageCircle className="h-[26px] w-[26px]" aria-hidden />} />
      <NavButton id="shifts" label="משמרות" pressed={pressed} onPress={onPress} icon={<ClipboardList className="h-[26px] w-[26px]" aria-hidden />} />
    </>
  );
}

function SurprisesMark() {
  return (
    <svg viewBox="0 0 72 72" aria-hidden className="h-[72px] w-[72px]">
      <circle cx="36" cy="36" r="30" fill="#9F1239" />
      <circle cx="36" cy="36" r="24" fill="#FB7185" />
      <rect x="22" y="32" width="28" height="18" rx="3" fill="#FFF7ED" />
      <rect x="33" y="32" width="6" height="18" fill="#9F1239" />
      <path d="M36 32c-6-8-16-6-16 0 8 0 12-2 16 0zM36 32c6-8 16-6 16 0-8 0-12-2-16 0z" fill="#FFE4E6" />
    </svg>
  );
}

function NavButton({
  id,
  label,
  pressed,
  onPress,
  icon
}: {
  id: string;
  label: string;
  pressed: string | null;
  onPress: (id: string) => void;
  icon: ReactNode;
}) {
  const active = pressed === id;
  return (
    <button
      type="button"
      data-testid={`demo-nav-${id}`}
      aria-pressed={active}
      className={`flex min-w-0 w-full flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-1.5 text-[13px] font-semibold leading-tight transition ${
        active ? "text-emerald-700" : "text-[#001F3F]/70 hover:bg-slate-50 hover:text-[#001F3F]"
      }`}
      onClick={() => onPress(id)}
    >
      <span className={active ? "[&_svg]:stroke-[2.25]" : "[&_svg]:stroke-[1.85]"}>{icon}</span>
      <span className="max-w-[5.25rem] truncate text-center">{label}</span>
    </button>
  );
}
