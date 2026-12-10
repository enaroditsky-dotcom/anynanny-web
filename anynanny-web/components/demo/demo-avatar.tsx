import { AnynannyMascotPortrait } from "@/components/brand/anynanny-mascot-portrait";

const PALETTES = [
  { ground: "#FDE7D6", hair: "#8C5A3C", skin: "#F6C7A8", shirt: "#F4A7B9" },
  { ground: "#E7F6EE", hair: "#6B4A32", skin: "#F3C3A4", shirt: "#7ED0A8" },
  { ground: "#F8E8EE", hair: "#7A4E62", skin: "#F6CDB8", shirt: "#E7A0B8" },
  { ground: "#E7F1FB", hair: "#5C4636", skin: "#F7D0B8", shirt: "#8EB7E8" },
  { ground: "#FBF3D8", hair: "#8A5A2A", skin: "#F0C094", shirt: "#F0C56E" },
  { ground: "#F3E9FB", hair: "#6A4E86", skin: "#F4C8B4", shirt: "#C3A6E8" }
] as const;

function paletteIndex(personId: string): number {
  let sum = 0;
  for (const char of personId) sum += char.charCodeAt(0);
  return sum % PALETTES.length;
}

/** Drawn fictional portrait. No photo, no remote URL, no real person. */
export function DemoAvatar({
  personId,
  name,
  className = "h-full w-full"
}: {
  personId: string;
  name: string;
  className?: string;
}) {
  if (personId.includes("sitter")) {
    return (
      <div className={`relative h-full w-full bg-[#F4FBF7] ${className}`} role="img" aria-label={`דיוקן בדיוני של ${name}`}>
        <AnynannyMascotPortrait className="h-full w-full" alt="" decorative />
      </div>
    );
  }
  const tone = PALETTES[paletteIndex(personId)] ?? PALETTES[0];
  return (
    <svg viewBox="0 0 80 80" role="img" aria-label={`דיוקן בדיוני של ${name}`} className={className}>
      <rect width="80" height="80" fill={tone.ground} />
      <path d="M8 80c6-22 18-32 32-32s26 10 32 32" fill={tone.shirt} />
      <circle cx="40" cy="36" r="16" fill={tone.skin} />
      <path d="M24 34c1-14 8-20 16-20s15 6 16 20c-3-7-8-10-16-10s-13 3-16 10z" fill={tone.hair} />
      <circle cx="34" cy="36" r="1.4" fill="#5C3A28" />
      <circle cx="46" cy="36" r="1.4" fill="#5C3A28" />
      <path d="M35 42c2 2 8 2 10 0" fill="none" stroke="#C47A6A" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Same circular frame as the parent dashboard photo. */
export function DemoAvatarFrame({ personId, name }: { personId: string; name: string }) {
  return (
    <div
      className="relative shrink-0"
      style={{ width: "clamp(110px, 34vw, 140px)", height: "clamp(110px, 34vw, 140px)" }}
    >
      <div className="h-full w-full overflow-hidden rounded-full border-[3px] border-white bg-white shadow-[0_12px_24px_-14px_rgba(0,31,63,0.55)]">
        <DemoAvatar personId={personId} name={name} />
      </div>
    </div>
  );
}

export function DemoVerifiedChip() {
  return (
    <span className="inline-flex items-center gap-1 rounded-2xl border border-[#C5A059]/65 bg-[linear-gradient(165deg,#FFF9E6_0%,#F3D98A_42%,#D4A017_76%,#F6E7B0_100%)] px-2 py-1 text-[11px] font-bold leading-tight text-[#5C4314]">
      זהות מאומתת
    </span>
  );
}
