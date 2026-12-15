"use client";

import { SearchBroadcastIncomingNotice } from "@/components/sitter/search-broadcast-incoming-notice";
import {
  SEARCH_BROADCAST_DECLINED_BODY,
  SEARCH_BROADCAST_DECLINED_TITLE,
  SEARCH_BROADCAST_DECLINED_ACTION
} from "@/lib/broadcast/search-broadcast";
import {
  OPERATIONAL_NOTICE_STACK_BOTTOM,
  OPERATIONAL_NOTICE_STACK_TOP
} from "@/lib/navigation/app-side-drawer";

/** Two synthetic cards in the same stack the live notifications use. */
export function SearchBroadcastNoticeLayoutPreview() {
  return (
    <main className="min-h-[80vh] px-3 py-4 text-right" dir="rtl">
      <p className="text-sm text-[#001F3F]">תוכן העמוד נשאר מתחת לכותרת. הכרטיסים צפים מתחתיה.</p>
      <div
        className="pointer-events-none fixed inset-x-0 z-[60] px-2"
        style={{ top: OPERATIONAL_NOTICE_STACK_TOP, bottom: OPERATIONAL_NOTICE_STACK_BOTTOM }}
      >
        <div className="pointer-events-none mx-auto flex h-full max-h-full w-full max-w-sm flex-col gap-2 overflow-y-auto">
          <article className="pointer-events-auto rounded-2xl border border-slate-200 bg-white p-3 text-right text-[#001F3F] shadow-md">
            <h2 className="text-sm font-bold">{SEARCH_BROADCAST_DECLINED_TITLE}</h2>
            <p className="mt-1 text-[12px] leading-snug">{SEARCH_BROADCAST_DECLINED_BODY}</p>
            <button type="button" className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-[#001F3F] px-3 text-[12px] font-bold text-white">
              {SEARCH_BROADCAST_DECLINED_ACTION}
            </button>
          </article>
          <SearchBroadcastIncomingNotice
            preview
            payload={{
              broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              city: "חיפה",
              booking_date: "2026-12-20",
              start_time: "18:00",
              end_time: "22:00"
            }}
            onDismiss={() => undefined}
            onDone={() => undefined}
          />
        </div>
      </div>
    </main>
  );
}
