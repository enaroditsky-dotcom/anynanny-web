"use client";

import { SearchBroadcastCard } from "@/components/parent/search-broadcast-card";
import { SearchBroadcastIncomingNotice } from "@/components/sitter/search-broadcast-incoming-notice";
import { PublicSitterSearchCardLink } from "@/components/sitter/public-sitter-search-card";
import { normalizeParentSearchFilters } from "@/lib/sitter/parent-search-filters";
import type { PublicSitterSearchCard } from "@/lib/sitter/sitter-profile";

const filters = normalizeParentSearchFilters({
  selectedCity: "חיפה",
  searchDate: "2026-12-20",
  searchEndDate: "2026-12-20",
  searchStartHour: "18",
  searchStartMinute: "00",
  searchEndHour: "22",
  searchEndMinute: "00"
});

const fixture = { recipientCount: 4, excludedVerifiedParentCount: 0, activeBroadcastCount: 2 };

const sampleSitters: PublicSitterSearchCard[] = [
  {
    id: "preview-sitter-1",
    display_name: "נועה כהן",
    nanny_serial: "AN-1001",
    years_experience: 6,
    has_car: true,
    working_cities: ["חיפה", "קרית ביאליק"],
    bio: "אוהבת פעילויות יצירה ומשחקים רגועים בערב.",
    hourly_rate_nis: 60,
    pricing_model: "hourly",
    avg_rating: 4.8,
    rating_count: 12,
    identity_verified: true,
    masked_phone: null,
    service_types: ["babysitter"],
    languages: "עברית, אנגלית"
  },
  {
    id: "preview-sitter-2",
    display_name: "Maya Elizabeth Richardson",
    nanny_serial: "AN-2048",
    years_experience: 2,
    has_car: false,
    working_cities: ["תל אביב-יפו", "רמת גן", "גבעתיים"],
    bio: null,
    hourly_rate_nis: 55,
    pricing_model: "hourly",
    avg_rating: null,
    rating_count: 0,
    identity_verified: false,
    masked_phone: null,
    service_types: ["babysitter"],
    languages: "English, עברית, Русский"
  }
];

export function SearchResultsPreview() {
  return (
    <div className="min-h-dvh bg-[#FDFBF6]" dir="rtl">
      <div className="bg-[#001F3F] px-4 py-3 text-sm font-bold text-white">AnyNanny</div>
      <p className="px-3 pt-2 text-center text-[11px] text-slate-500">
        תצוגה מקומית. לא נשלחת פנייה ולא נחשפים פרטים אישיים.
      </p>
      <main className="mx-auto w-full max-w-md space-y-2 px-1 pb-16 pt-1">
        <header className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-0.5 text-right">
            <h1 className="text-lg font-bold leading-tight text-[#001F3F]">בייביסיטריות זמינות</h1>
            <p className="text-xs font-semibold leading-tight text-[#001F3F]">סה״כ נמצאו 2 תוצאות</p>
            <p className="text-[11px] leading-tight text-slate-600">ממוינים לפי דירוג ממוצע (גבוה קודם).</p>
          </div>
          <div className="flex shrink-0 justify-end">
            <span className="inline-flex min-h-9 items-center rounded-xl border border-navy-header/15 bg-white px-2 py-1 text-[11px] font-semibold text-[#001F3F]">
              ← חזרה לשינוי תנאי החיפוש
            </span>
          </div>
        </header>
        <SearchBroadcastCard
          filters={filters}
          returnPath="/parent/search/results"
          fixture={fixture}
        />
        <div className="space-y-2">
          {sampleSitters.map((sitter) => (
            <PublicSitterSearchCardLink
              key={sitter.id}
              sitter={sitter}
              grantedPhone={sitter.id === "preview-sitter-2" ? "0500000000" : null}
            />
          ))}
        </div>
        <div className="pt-2">
          <SearchBroadcastIncomingNotice
            payload={{
              broadcast_id: "preview-broadcast",
              city: "חיפה",
              booking_date: "2026-12-20",
              start_time: "18:00",
              end_time: "22:00"
            }}
            preview
            onDismiss={() => undefined}
            onDone={() => undefined}
          />
        </div>
      </main>
    </div>
  );
}
