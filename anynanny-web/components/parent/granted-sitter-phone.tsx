"use client";

import { formatContactPhoneDisplay, normalizeIsraeliMobileForStorage } from "@/lib/profile/contact-phone";

export function GrantedSitterPhone({ phone }: { phone: string }) {
  const stored = normalizeIsraeliMobileForStorage(phone);
  if (!stored) return null;
  const display = formatContactPhoneDisplay(stored);
  const international = `972${stored.slice(1)}`;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2" dir="rtl">
      <a
        href={`tel:+${international}`}
        className="inline-flex min-h-11 items-center rounded-xl bg-[#001F3F] px-3 text-sm font-bold text-white"
      >
        {display}
      </a>
      <a
        href={`https://wa.me/${international}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center rounded-xl border border-[#C5A059] bg-[#FFF8E8] px-3 text-sm font-bold text-[#001F3F]"
      >
        WhatsApp
      </a>
    </div>
  );
}
