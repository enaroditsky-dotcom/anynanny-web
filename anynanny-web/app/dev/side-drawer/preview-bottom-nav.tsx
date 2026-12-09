"use client";

import Image from "next/image";
import { Calendar, CalendarRange, ClipboardList, History, MessageCircle, Wallet, type LucideIcon } from "lucide-react";

type PreviewRole = "parent" | "sitter";

type Slot = {
  label: string;
  Icon: LucideIcon;
};

const PARENT_SIDES: Slot[] = [
  { label: "ארנק", Icon: Wallet },
  { label: "יומן", Icon: Calendar },
  { label: "הודעות", Icon: MessageCircle },
  { label: "היסטוריה", Icon: History }
];

const SITTER_SIDES: Slot[] = [
  { label: "ארנק", Icon: Wallet },
  { label: "יומן עבודה", Icon: CalendarRange },
  { label: "הודעות", Icon: MessageCircle },
  { label: "משמרות", Icon: ClipboardList }
];

const SURFACE =
  "fixed bottom-0 left-0 right-0 z-50 w-full border-t border-slate-200/80 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_-12px_rgba(15,23,42,0.12)] backdrop-blur-sm";

function stop(event: { preventDefault: () => void; stopPropagation: () => void }) {
  event.preventDefault();
  event.stopPropagation();
}

function PreviewSlot({ item }: { item: Slot }) {
  const Icon = item.Icon;
  return (
    <button
      type="button"
      data-preview-nav={item.label}
      className="flex min-w-0 w-full flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-1.5 text-[13px] font-semibold leading-tight text-navy-header/70"
      onClick={stop}
    >
      <Icon className="h-[26px] w-[26px] shrink-0 stroke-[1.85]" aria-hidden />
      <span className="max-w-[5.25rem] truncate text-center">{item.label}</span>
    </button>
  );
}

function PreviewHome({ onHomePress }: { onHomePress?: () => void }) {
  return (
    <button
      type="button"
      data-preview-nav="home"
      aria-label="בית"
      className="group relative z-10 -mt-7 flex w-full flex-col items-center justify-end gap-1 outline-none"
      onClick={(event) => {
        stop(event);
        onHomePress?.();
      }}
    >
      <Image
        src="/home-button.png"
        alt=""
        width={1254}
        height={1254}
        sizes="72px"
        className="h-[72px] w-[72px] object-contain"
      />
      <span className="max-w-[5.5rem] text-center text-[11px] font-bold leading-tight text-navy-header/80">
        בית
      </span>
    </button>
  );
}

/** Visual copy of the five-slot bar. Buttons do not navigate. */
export function PreviewBottomNav({ role, onHomePress }: { role: PreviewRole; onHomePress?: () => void }) {
  const sides = role === "sitter" ? SITTER_SIDES : PARENT_SIDES;
  const [leftA, leftB, rightA, rightB] = sides;

  return (
    <nav aria-label="ניווט ראשי" data-preview-bottom-nav={role} className={SURFACE}>
      <div className="mx-auto grid w-full max-w-md grid-cols-5 items-end gap-0.5" dir="ltr">
        <PreviewSlot item={leftA} />
        <PreviewSlot item={leftB} />
        <PreviewHome onHomePress={onHomePress} />
        <PreviewSlot item={rightA} />
        <PreviewSlot item={rightB} />
      </div>
    </nav>
  );
}
