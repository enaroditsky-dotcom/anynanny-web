"use client";

import { AnyNannyLogo } from "@/components/brand/anynanny-logo";

type DemoRoleScreenProps = {
  onChooseParent: () => void;
  onChooseSitter: () => void;
};

const CHOICE_CLASS =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-base font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F] focus-visible:ring-offset-2";

export function DemoRoleScreen({ onChooseParent, onChooseSitter }: DemoRoleScreenProps) {
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-lg flex-col items-center px-4 py-8 text-center">
      <AnyNannyLogo variant="hero" />
      <h1 className="mt-6 text-2xl font-bold leading-snug text-[#001F3F] sm:text-3xl">בואו להתנסות ב־AnyNanny</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">בחרו איך להתחיל.</p>
      <div className="mt-6 flex w-full max-w-sm flex-col gap-3">
        <button
          type="button"
          data-testid="demo-role-parent"
          className={`${CHOICE_CLASS} bg-[#001F3F] text-white hover:bg-[#003366]`}
          onClick={onChooseParent}
        >
          אני הורה
        </button>
        <button
          type="button"
          data-testid="demo-role-sitter"
          className={`${CHOICE_CLASS} border border-[#001F3F] bg-white text-[#001F3F] hover:bg-[#FDFBF6]`}
          onClick={onChooseSitter}
        >
          אני בייביסיטרית
        </button>
      </div>
      <p className="mt-6 max-w-md text-xs leading-relaxed text-slate-500" data-testid="demo-disclaimer">
        כל הפעולות בסימולציה הן להמחשה בלבד.
      </p>
    </main>
  );
}
