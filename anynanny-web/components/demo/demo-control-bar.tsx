"use client";

type DemoControlBarProps = {
  paused: boolean;
  scenarioActive: boolean;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onRoles: () => void;
  onExit: () => void;
  onClose: () => void;
};

const ITEM_CLASS =
  "flex min-h-11 w-full items-center justify-start rounded-xl px-3 text-sm font-bold text-[#001F3F] transition hover:bg-[#FDFBF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F] disabled:cursor-not-allowed disabled:opacity-40";

export function DemoControlBar({
  paused,
  scenarioActive,
  onPause,
  onResume,
  onRestart,
  onRoles,
  onExit,
  onClose
}: DemoControlBarProps) {
  return (
    <div
      role="menu"
      aria-label="פקדי ההדגמה"
      data-testid="demo-control-bar"
      className="w-64 rounded-2xl border border-[#001F3F]/10 bg-white p-2 text-right shadow-[0_18px_40px_-24px_rgba(15,23,42,0.45)]"
    >
      <p className="px-3 pt-1 text-[11px] font-bold tracking-wide text-slate-500">מצב הדגמה</p>
      <p className="px-3 pb-2 text-xs leading-relaxed text-slate-500">כל הפעולות כאן הן להמחשה בלבד.</p>
      {paused ? (
        <p className="mx-2 mb-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800" role="status">
          ההדגמה מושהית
        </p>
      ) : null}
      <button type="button" role="menuitem" className={ITEM_CLASS} data-testid="demo-pause" onClick={onPause} disabled={!scenarioActive || paused}>
        עצירה
      </button>
      <button type="button" role="menuitem" className={ITEM_CLASS} data-testid="demo-resume" onClick={onResume} disabled={!scenarioActive || !paused}>
        המשך
      </button>
      <button type="button" role="menuitem" className={ITEM_CLASS} data-testid="demo-restart" onClick={onRestart} disabled={!scenarioActive}>
        התחלה מחדש
      </button>
      <button
        type="button"
        role="menuitem"
        className={ITEM_CLASS}
        data-testid="demo-menu-roles"
        onClick={() => {
          onClose();
          onRoles();
        }}
        disabled={!scenarioActive}
      >
        ↩ חזרה לבחירת תפקיד
      </button>
      <button
        type="button"
        role="menuitem"
        className={ITEM_CLASS}
        data-testid="demo-exit"
        onClick={() => {
          onClose();
          onExit();
        }}
      >
        יציאה
      </button>
    </div>
  );
}
