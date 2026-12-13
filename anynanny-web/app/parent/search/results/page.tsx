"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { AuthRetryStatus } from "@/lib/auth/use-online-retry-nonce";
import { SearchBroadcastCard } from "@/components/parent/search-broadcast-card";
import { SEARCH_BROADCAST_RESULTS_ANCHOR } from "@/lib/broadcast/search-broadcast-rules";
import { PublicSitterSearchCardLink } from "@/components/sitter/public-sitter-search-card";
import type { PublicSitterSearchCard } from "@/lib/sitter/sitter-profile";
import {
  isSerialTargetedSearch,
  normalizeParentSearchFilters,
  parentSearchFiltersPath,
  parentSearchResultsPath,
  parseFiltersFromSearchParams
} from "@/lib/sitter/parent-search-filters";
import { validateParentSearchCriteria } from "@/lib/sitter/parent-search-validation";
import { runParentSitterSearch } from "@/lib/sitter/parent-sitter-search";
import { applyFavoritesOnlyFilter, parentFavoritesSearchEmptyMessage } from "@/lib/favorites/parent-favorite-rules";
import { listParentFavoriteSitterIds } from "@/lib/favorites/parent-favorites";
import { CONTACT_PHONES_BATCH_LIMIT } from "@/lib/inquiries/contact-phone-batch";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { BOOKINGS_TABLE } from "@/lib/bookings/constants";
import { relevantInquiryStatusForSitter } from "@/lib/inquiries/messages";
import type { SitterPhoneLockContext } from "@/lib/sitter/phone-lock-guidance";

function normalizeParentSearchError(error: string | null): string | null {
  if (!error) return null;
  if (/נמצאו\s+\d+\s+מטפלות/.test(error)) return null;
  return error;
}

function ParentSearchResultsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isLoading, signedIn, effectiveRole, user, authRetryExhausted, retryAuthentication } = useAuth();

  const searchQuery = searchParams.toString();

  const filters = useMemo(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams]
  );

  const criteria = useMemo(() => validateParentSearchCriteria(filters), [filters]);

  const searchKey = useMemo(
    () => JSON.stringify(normalizeParentSearchFilters(filters)),
    [filters]
  );

  const [sitters, setSitters] = useState<PublicSitterSearchCard[]>([]);
  const [grantedPhones, setGrantedPhones] = useState<Record<string, string>>({});
  const [phoneContextBySitter, setPhoneContextBySitter] = useState<Record<string, SitterPhoneLockContext>>({});
  const [listLoading, setListLoading] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  const loadedKeyRef = useRef<string | null>(null);
  const sittersRef = useRef<PublicSitterSearchCard[]>([]);
  const phoneLoadSeq = useRef(0);
  sittersRef.current = sitters;

  const loadGrantedPhones = useCallback(async (cards: PublicSitterSearchCard[]): Promise<number> => {
    const seq = ++phoneLoadSeq.current;
    const sitterIds = cards.map((card) => card.id).filter((id) => id.trim().length > 0);
    if (sitterIds.length === 0) {
      if (seq !== phoneLoadSeq.current) return 0;
      setGrantedPhones({});
      setPhoneContextBySitter({});
      return 0;
    }
    const next: Record<string, string> = {};
    try {
      for (let offset = 0; offset < sitterIds.length; offset += CONTACT_PHONES_BATCH_LIMIT) {
        const batch = sitterIds.slice(offset, offset + CONTACT_PHONES_BATCH_LIMIT);
        const response = await fetch("/api/parent/contact-phones", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sitterIds: batch })
        });
        const json = (await response.json().catch(() => null)) as { phones?: Record<string, unknown> } | null;
        if (seq !== phoneLoadSeq.current) return 0;
        if (!response.ok || !json?.phones || typeof json.phones !== "object") continue;
        for (const [id, phone] of Object.entries(json.phones)) {
          if (typeof phone === "string" && phone.trim()) next[id] = phone;
        }
      }
      if (seq !== phoneLoadSeq.current) return 0;
      setGrantedPhones(next);
    } catch {
      if (seq !== phoneLoadSeq.current) return 0;
      setGrantedPhones(next);
    }

    const context: Record<string, SitterPhoneLockContext> = {};
    const inquiryRows: Array<{ sitterId?: string | null; status?: string | null; createdAt?: string | null }> = [];
    try {
      const inquiryResponse = await fetch("/api/parent/inquiries", {
        credentials: "same-origin",
        cache: "no-store"
      });
      const inquiryJson = (await inquiryResponse.json().catch(() => null)) as {
        inquiries?: Array<{ sitterId?: string; status?: string; createdAt?: string }>;
      } | null;
      if (inquiryResponse.ok && Array.isArray(inquiryJson?.inquiries)) {
        inquiryRows.push(...inquiryJson.inquiries);
      }
    } catch {
      inquiryRows.length = 0;
    }
    const pendingIds = new Set<string>();
    const supabase = getSupabaseBrowserClient();
    if (user?.id && supabase) {
      const { data } = await supabase
        .from(BOOKINGS_TABLE)
        .select("sitter_id")
        .eq("parent_id", user.id)
        .eq("status", "pending")
        .in("sitter_id", sitterIds);
      for (const row of data ?? []) {
        const id = String((row as { sitter_id?: string }).sitter_id ?? "").trim();
        if (id) pendingIds.add(id);
      }
    }
    if (seq !== phoneLoadSeq.current) return 0;
    for (const id of sitterIds) {
      const inquiryStatus = relevantInquiryStatusForSitter(inquiryRows, id);
      context[id] = {
        inquiryStatus,
        hasPendingBooking: pendingIds.has(id)
      };
    }
    setPhoneContextBySitter(context);
    return Object.keys(next).length;
  }, [user?.id]);

  useEffect(() => {
    if (isLoading) return;
    if (!signedIn) {
      router.replace("/auth/login?next=/parent/search/results");
      return;
    }
    if (effectiveRole === "sitter") {
      router.replace("/sitter/dashboard");
    }
  }, [isLoading, signedIn, effectiveRole, router]);

  const runSearch = useCallback(
    async (opts?: { force?: boolean }) => {
      if (!criteria.ok) {
        setSitters([]);
        setGrantedPhones({});
        setSearchError(criteria.error);
        setListLoading(false);
        loadedKeyRef.current = null;
        return;
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setSearchError("Supabase לא מוגדר.");
        setSitters([]);
        setGrantedPhones({});
        setListLoading(false);
        return;
      }

      const alreadyLoaded = loadedKeyRef.current === searchKey;
      if (alreadyLoaded && !opts?.force) return;

      const normalized = criteria.filters;

      if (!alreadyLoaded) setListLoading(true);
      setSearchError(null);

      try {
        const { cards, error } = await runParentSitterSearch(supabase, normalized);

        if (error) {
          console.warn("[parent/search/results] search error:", error);
          setSearchError(normalizeParentSearchError(error));
          setSitters([]);
          setGrantedPhones({});
          loadedKeyRef.current = null;
          return;
        }

        let visible = cards;
        if (normalized.favoritesOnly) {
          const favorites = await listParentFavoriteSitterIds(supabase);
          if (favorites.error) {
            setSearchError(favorites.error);
            setSitters([]);
            setGrantedPhones({});
            loadedKeyRef.current = null;
            return;
          }
          visible = applyFavoritesOnlyFilter(cards, favorites.ids, true);
        }

        setSearchError(null);
        setSitters(visible);
        loadedKeyRef.current = searchKey;
        void loadGrantedPhones(visible);
      } catch (error) {
        console.warn("[parent/search/results] search threw:", error);
        setSearchError(null);
        setSitters([]);
        setGrantedPhones({});
        loadedKeyRef.current = null;
      } finally {
        setListLoading(false);
      }
    },
    [criteria, loadGrantedPhones, searchKey]
  );

  useEffect(() => {
    function refreshGrantedPhones() {
      if (document.visibilityState === "hidden") return;
      if (sittersRef.current.length === 0) return;
      void loadGrantedPhones(sittersRef.current);
    }
    window.addEventListener("focus", refreshGrantedPhones);
    window.addEventListener("pageshow", refreshGrantedPhones);
    document.addEventListener("visibilitychange", refreshGrantedPhones);
    return () => {
      window.removeEventListener("focus", refreshGrantedPhones);
      window.removeEventListener("pageshow", refreshGrantedPhones);
      document.removeEventListener("visibilitychange", refreshGrantedPhones);
    };
  }, [loadGrantedPhones]);

  const authSettled = !isLoading;
  const showContent = authSettled && signedIn && effectiveRole === "parent";
  const broadcastFilters = criteria.ok ? criteria.filters : null;
  const serialLookupActive = isSerialTargetedSearch(normalizeParentSearchFilters(filters));
  const visibleSearchError = criteria.ok && serialLookupActive ? null : searchError;

  useEffect(() => {
    if (!showContent) return;
    void runSearch();
  }, [runSearch, showContent]);

  const showWait = !authSettled || (signedIn && effectiveRole === null);
  const redirectingToLogin = authSettled && !signedIn;

  const resultsCountLabel = listLoading
    ? "טוען תוצאות…"
    : `סה״כ נמצאו ${sitters.length} תוצאות`;

  return (
    <main className="mx-auto w-full max-w-md space-y-4 bg-[#FDFBF6] pb-24 pt-2" dir="rtl">
      {showContent ? (
        <header className="space-y-1 px-1 text-right">
          <h1 className="text-xl font-bold text-[#001F3F]">
            {filters.serviceType === "lactation_consultant"
              ? "יועצות הנקה זמינות"
              : filters.serviceType === "sleep_consultant"
                ? "יועצות שינה זמינות"
                : filters.serviceType === "doula"
                  ? "דולות זמינות"
                  : "בייביסיטריות זמינות"}
          </h1>
          <p data-results-count className="text-sm font-semibold text-[#001F3F]">
            {resultsCountLabel}
          </p>
          {!listLoading && !visibleSearchError && !serialLookupActive && sitters.length > 0 ? (
            <p className="text-xs text-slate-600">ממוינים לפי דירוג ממוצע (גבוה קודם).</p>
          ) : null}
        </header>
      ) : null}
      {/* justify-end on this RTL page places the link on the physical left. */}
      <div className="relative bg-[#FDFBF6] px-1 py-1">
        <div className="flex justify-end">
          <Link
            href={parentSearchFiltersPath(filters)}
            className="inline-flex min-h-11 max-w-full items-center justify-center gap-1 rounded-xl border border-navy-header/15 bg-white px-2.5 py-1.5 text-xs font-semibold leading-tight text-[#001F3F] shadow-soft transition hover:border-navy-header/25 hover:bg-brand-cream active:scale-[0.99]"
          >
            <span aria-hidden>←</span>
            חזרה לשינוי תנאי החיפוש
          </Link>
        </div>
      </div>

      {showWait ? (
        authRetryExhausted && !signedIn ? (
          <AuthRetryStatus exhausted onRetry={() => void retryAuthentication()} pending="טוען…" />
        ) : (
          <p className="px-1 text-right text-sm text-slate-600">טוען…</p>
        )
      ) : redirectingToLogin ? (
        <p className="px-1 text-right text-sm text-slate-600">מעבירים להתחברות…</p>
      ) : !showContent ? (
        <p className="px-1 text-right text-sm text-slate-600">טוען…</p>
      ) : null}

      {showContent ? (
        <>
          {listLoading ? (
            <p className="px-1 text-right text-sm text-slate-600">טוען תוצאות…</p>
          ) : (
            <section className="space-y-3 px-1">
              {visibleSearchError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-right text-sm text-rose-900">
                  {visibleSearchError}
                </p>
              ) : null}

              {sitters.length === 0 && !visibleSearchError ? (
                <p className="rounded-2xl border border-navy-header/10 bg-white p-4 text-center text-sm text-slate-600 shadow-soft">
                  {parentFavoritesSearchEmptyMessage(filters.favoritesOnly, sitters.length) ??
                    (serialLookupActive
                      ? "לא נמצאה בייביסיטר פנויה עם מספר אישי זה לשעות שבחרת."
                      : "לא נמצאו בייביסיטרים פנויים לשעות שבחרת. נסו שעות אחרות או בייביסיטר אחרת.")}

                </p>
              ) : null}

              {broadcastFilters && sitters.length > 0 ? (
                <SearchBroadcastCard
                  key={searchKey}
                  filters={broadcastFilters}
                  returnPath={parentSearchResultsPath(broadcastFilters)}
                  onSent={async () => {
                    if (!broadcastFilters) return 0;
                    router.replace(parentSearchResultsPath(broadcastFilters));
                    return loadGrantedPhones(sittersRef.current);
                  }}
                />
              ) : null}

              <div id={SEARCH_BROADCAST_RESULTS_ANCHOR}>
              {sitters.map((s) => (
                <PublicSitterSearchCardLink
                  key={s.id}
                  sitter={s}
                  query={searchQuery}
                  grantedPhone={grantedPhones[s.id] ?? null}
                  phoneContext={phoneContextBySitter[s.id]}
                />
              ))}
              </div>
            </section>
          )}
        </>
      ) : null}
    </main>
  );
}

export default function ParentSearchResultsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-md bg-[#FDFBF6] px-1 py-6 text-right text-sm text-slate-600" dir="rtl">
          טוען תוצאות…
        </main>
      }
    >
      <ParentSearchResultsInner />
    </Suspense>
  );
}