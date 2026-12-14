"use client";

import { useState } from "react";
import { SearchBroadcastInterestNotice } from "@/components/parent/search-broadcast-interest-notice";
import type { CanonicalNotificationPayload } from "@/lib/notifications/kinds";

const sitterId = "22222222-2222-4222-8222-222222222222";

const openPayload: CanonicalNotificationPayload = {
  broadcast_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  sitter_id: sitterId,
  decision: "interested",
  booking_date: "2026-12-20",
  end_booking_date: "2026-12-20",
  start_time: "18:00",
  end_time: "22:00",
  expires_at: "2026-12-20T16:00:00.000Z"
};

const closedPayload: CanonicalNotificationPayload = {
  ...openPayload,
  broadcast_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  expires_at: "2020-01-01T00:00:00.000Z"
};

const previewProfile = {
  name: "נועה כהן",
  serial: "AN-1001",
  city: "חיפה",
  rate: "₪60 / שעה"
};

export function SearchBroadcastResponsePreview() {
  const [opened, setOpened] = useState<string | null>(null);

  return (
    <main className="mx-auto min-h-screen w-full max-w-[390px] bg-[#FDFBF6] px-3 py-4" dir="rtl">
      <p className="mb-3 text-center text-[11px] text-slate-500">תצוגה מקומית. לא נשלחת פנייה ולא נפתחת הזמנה.</p>
      <div className="flex flex-col gap-3">
        <SearchBroadcastInterestNotice
          payload={openPayload}
          preview={{ ...previewProfile, availabilityCurrent: true }}
          onDismiss={() => setOpened(null)}
          onNavigate={setOpened}
        />
        <SearchBroadcastInterestNotice
          payload={closedPayload}
          preview={{ ...previewProfile, availabilityCurrent: false }}
          onDismiss={() => setOpened(null)}
          onNavigate={setOpened}
        />
      </div>
      {opened ? (
        <p className="mt-3 break-all text-center text-[12px] font-medium text-[#001F3F]" role="status">
          {opened}
        </p>
      ) : null}
    </main>
  );
}
