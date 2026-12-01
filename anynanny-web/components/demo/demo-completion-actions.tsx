import { DEMO_COMPLETION_FINISH } from "@/lib/demo/shell/parent-flow";

type CompletionLink = {
  label: string;
  href: string;
  category: string;
};

const PRIMARY_CLASS =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#001F3F] px-5 text-sm font-bold text-white";
const SECONDARY_CLASS =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#001F3F]/15 bg-white px-4 text-sm font-bold text-[#001F3F]";

export function DemoCompletionActions({
  completionCta,
  onFinish,
  onRestart,
  onOtherRole
}: {
  completionCta: CompletionLink | null;
  onFinish: () => void;
  onRestart: () => void;
  onOtherRole: () => void;
}) {
  return (
    <div className="grid gap-2">
      <button type="button" data-testid="demo-open-feedback" className={PRIMARY_CLASS} onClick={onFinish}>
        {DEMO_COMPLETION_FINISH}
      </button>
      {completionCta ? (
        <a
          href={completionCta.href}
          data-testid="demo-completion-cta"
          data-cta-category={completionCta.category}
          className={SECONDARY_CLASS}
        >
          {completionCta.label}
        </a>
      ) : null}
      <button type="button" data-testid="demo-restart-scenario" className={SECONDARY_CLASS} onClick={onRestart}>
        התחלה מחדש של אותו תפקיד
      </button>
      <button type="button" data-testid="demo-other-role" className={SECONDARY_CLASS} onClick={onOtherRole}>
        נסו את התפקיד השני
      </button>
    </div>
  );
}
