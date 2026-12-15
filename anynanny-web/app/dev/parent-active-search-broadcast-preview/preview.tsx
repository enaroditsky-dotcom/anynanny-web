"use client";

import { ParentActiveSearchBroadcasts } from "@/components/parent/parent-active-search-broadcasts";

const BROADCAST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SITTER_ID = "22222222-2222-4222-8222-222222222222";

/** Synthetic parent dashboard card. It does not call Supabase or send a cancellation. */
export function ParentActiveSearchBroadcastPreview() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-md bg-[#EAF7EE] px-3 py-6" dir="rtl">
      <ParentActiveSearchBroadcasts
        fixture={[
          {
            id: BROADCAST_ID,
            city: "חיפה",
            dateLabel: "20.12.2026",
            hoursLabel: "18:00–22:00",
            recipientCount: 11,
            interestedCount: 1,
            declinedCount: 2,
            awaitingCount: 8,
            interested: [
              {
                sitterId: SITTER_ID,
                name: "נועה כהן",
                serial: "1042",
                city: "חיפה",
                rate: "60 ₪",
                bookingDate: "2026-12-20",
                endBookingDate: "2026-12-20",
                startTime: "18:00",
                endTime: "22:00",
                availabilityCurrent: true
              }
            ]
          }
        ]}
      />
    </main>
  );
}
