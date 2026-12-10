"use client";

import {
  DEMO_INTRO_CHAT,
  DEMO_INTRO_DISCLAIMER,
  DEMO_INTRO_FLOW,
  DEMO_INTRO_NOTICE_TITLE,
  DEMO_INTRO_PARAGRAPHS,
  DEMO_INTRO_START,
  DEMO_INTRO_TITLE,
  DEMO_INTRO_WHATSAPP
} from "@/lib/demo/shell/introduction-copy";

function withBrand(text: string) {
  const parts = text.split("AnyNanny");
  return parts.map((part, index) => (
    <span key={`${part}-${index}`}>
      {part}
      {index < parts.length - 1 ? <span dir="ltr">AnyNanny</span> : null}
    </span>
  ));
}

const START_CLASS =
  "mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#001F3F] px-5 text-base font-bold text-white transition hover:bg-[#003366] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F] focus-visible:ring-offset-2";

export function DemoIntroduction({ onStart }: { onStart: () => void }) {
  return (
    <main className="mx-auto w-full min-w-0 max-w-xl px-4 py-6 text-right sm:py-8" data-testid="demo-introduction">
      <h1 className="text-2xl font-bold leading-snug text-[#001F3F] sm:text-3xl">{withBrand(DEMO_INTRO_TITLE)}</h1>
      <div className="mt-5 space-y-4 text-base leading-relaxed text-slate-700">
        {DEMO_INTRO_PARAGRAPHS.map((paragraph) => (
          <p key={paragraph}>{withBrand(paragraph)}</p>
        ))}
        <div className="space-y-3 rounded-2xl bg-white px-4 py-4 shadow-[0_10px_24px_-18px_rgba(0,31,63,0.45)]">
          <h2 className="text-base font-bold text-[#001F3F]">{DEMO_INTRO_NOTICE_TITLE}</h2>
          <p data-testid="demo-intro-chat">{DEMO_INTRO_CHAT}</p>
          <p data-testid="demo-intro-whatsapp">{DEMO_INTRO_WHATSAPP}</p>
        </div>
        {DEMO_INTRO_FLOW.map((paragraph) => (
          <p key={paragraph}>{withBrand(paragraph)}</p>
        ))}
      </div>
      <button type="button" className={START_CLASS} data-testid="demo-start" onClick={onStart}>
        {DEMO_INTRO_START}
      </button>
      <p className="mt-4 text-center text-xs leading-relaxed text-slate-500" data-testid="demo-intro-disclaimer">
        {DEMO_INTRO_DISCLAIMER}
      </p>
    </main>
  );
}
