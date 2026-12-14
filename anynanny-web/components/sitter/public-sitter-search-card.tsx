import Link from "next/link";
import { Star } from "lucide-react";
import { GrantedSitterPhone } from "@/components/parent/granted-sitter-phone";
import { MaskedSitterPhone } from "@/components/parent/masked-sitter-phone";
import type { PublicSitterSearchCard } from "@/lib/sitter/sitter-profile";
import {
  ExpertServiceBadge,
  resolveExpertServiceKind,
  type ExpertServiceKind
} from "@/components/sitter/expert-service-icons";
import { isExpertOnlyServiceKind } from "@/lib/sitter/expert-profile";
import {
  bioExcerpt,
  formatParentFacingPriceLabel,
  formatPublicExperienceLabel,
  formatPublicLanguagesLabel,
  formatSearchCardRatingLine,
  formatSearchCardWorkingCities,
  resolveSitterCardTitle,
  transportBadgeLabel
} from "@/lib/sitter/public-search-card";
import { VerifiedUserBadge, VERIFIED_IDENTITY_LABEL } from "@/components/identity/verified-user-badge";
import type { SitterPhoneLockContext } from "@/lib/sitter/phone-lock-guidance";

export function parentSitterProfilePath(sitterId: string, query?: string): string {
  const id = sitterId.trim();
  if (!id || id === "undefined" || id === "null") return "/parent/search";
  const base = `/parent/sitter/${encodeURIComponent(id)}`;
  const trimmedQuery = (query ?? "").replace(/^\?/, "").trim();
  return trimmedQuery ? `${base}?${trimmedQuery}` : base;
}

/** Full public profile href when opened from an active Broadcast Radar session. */
export function parentSitterProfilePathFromBroadcast(
  sitterId: string,
  broadcast: { alertId: string; city: string; serviceType?: string | null }
): string {
  const base = parentSitterProfilePath(sitterId);
  if (base === "/parent/search") return base;

  const params = new URLSearchParams({
    from: "broadcast",
    alertId: broadcast.alertId,
    city: broadcast.city
  });
  const serviceType = (broadcast.serviceType ?? "").trim();
  if (serviceType && serviceType !== "sitter") {
    params.set("type", serviceType);
  }
  return `${base}?${params.toString()}`;
}

function resolveCardServiceKinds(sitter: PublicSitterSearchCard): ExpertServiceKind[] {
  const raw = sitter.service_types;
  if (!Array.isArray(raw) || raw.length === 0) return ["babysitter"];
  const kinds = Array.from(new Set(raw.map((v) => resolveExpertServiceKind(v))));
  return kinds.length > 0 ? kinds : ["babysitter"];
}

function SearchCardRatingBox({ sitter }: { sitter: PublicSitterSearchCard }) {
  return (
    <div className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 ring-1 ring-amber-200/80">
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden />
      <span className="max-w-[5.5rem] text-center text-[11px] font-bold leading-tight tabular-nums text-amber-950">
        {formatSearchCardRatingLine(sitter)}
      </span>
    </div>
  );
}

function SearchCardFacts({
  serviceKinds,
  experienceLabel,
  isExpertCard,
  hasCar,
  languagesLabel,
  serviceAreas,
  rateLabel
}: {
  serviceKinds: ExpertServiceKind[];
  experienceLabel: string;
  isExpertCard: boolean;
  hasCar: boolean;
  languagesLabel: string | null;
  serviceAreas: string;
  rateLabel: string;
}) {
  const rateMissing = rateLabel === "מחיר לא צוין";
  return (
    <>
      <div className="mt-1 flex flex-wrap items-center justify-start gap-1">
        {serviceKinds.map((kind) => (
          <ExpertServiceBadge key={kind} kind={kind} className="px-2 py-0 text-[11px]" />
        ))}
        <span
          className="rounded-full bg-sky-50 px-2 py-0 text-[11px] font-semibold text-sky-900 ring-1 ring-sky-200/80"
          dir="rtl"
        >
          {experienceLabel}
        </span>
        {!isExpertCard ? (
          <span className="rounded-full bg-violet-50 px-2 py-0 text-[11px] font-semibold text-violet-900 ring-1 ring-violet-200/80">
            {transportBadgeLabel(hasCar)}
          </span>
        ) : null}
        <span
          className={`rounded-full px-2 py-0.5 text-sm font-bold ${
            rateMissing ? "bg-slate-50 text-slate-500" : "bg-[#001F3F]/5 text-[#001F3F] ring-1 ring-[#001F3F]/15"
          }`}
          dir="rtl"
        >
          {rateLabel}
        </span>
      </div>
      {languagesLabel ? (
        <p className="mt-1 text-xs font-semibold leading-snug text-[#001F3F]" dir="rtl">
          <span className="font-bold text-slate-700">שפות: </span>
          {languagesLabel}
        </p>
      ) : null}
      <p className="mt-0.5 text-xs leading-snug text-slate-600 unicode-bidi-isolate" dir="rtl">
        <span className="font-semibold text-slate-700">אזורי שירות: </span>
        <span>{serviceAreas}</span>
      </p>
    </>
  );
}

function SearchCardBio({ bio }: { bio: string | null }) {
  const excerpt = bioExcerpt(bio);
  if (!excerpt) return null;
  return (
    <p className="mt-1 line-clamp-3 text-xs leading-snug text-slate-700" dir="rtl">
      {excerpt}
    </p>
  );
}

export function PublicSitterSearchCardLink({
  sitter,
  query,
  grantedPhone = null,
  phoneContext
}: {
  sitter: PublicSitterSearchCard;
  query?: string;
  grantedPhone?: string | null;
  phoneContext?: SitterPhoneLockContext;
}) {
  const title = resolveSitterCardTitle(sitter);
  const rateLabel = formatParentFacingPriceLabel({
    pricing_model: sitter.pricing_model,
    hourly_rate_nis: sitter.hourly_rate_nis,
    package_price_nis: sitter.package_price_nis
  });
  const profileHref = parentSitterProfilePath(sitter.id, query);
  const serviceAreas = formatSearchCardWorkingCities(sitter.working_cities);
  const serviceKinds = resolveCardServiceKinds(sitter);
  const isExpertCard = serviceKinds.some((kind) => isExpertOnlyServiceKind(kind));
  const experienceLabel = formatPublicExperienceLabel({
    isExpert: isExpertCard,
    years_experience: sitter.years_experience,
    certifications: sitter.certifications,
    service_types: sitter.service_types
  });
  const languagesLabel = formatPublicLanguagesLabel(sitter.languages);
  const facts = {
    serviceKinds,
    experienceLabel,
    isExpertCard,
    hasCar: sitter.has_car,
    languagesLabel,
    serviceAreas,
    rateLabel
  };
  const phone = grantedPhone ? (
    <GrantedSitterPhone phone={grantedPhone} />
  ) : (
    <MaskedSitterPhone variant="search" maskedPhone={sitter.masked_phone ?? null} phoneContext={phoneContext} />
  );

  return (
    <article className="overflow-x-hidden rounded-2xl border border-navy-header/12 bg-white p-2.5 shadow-soft transition hover:border-navy-header/25 hover:shadow-md">
      <div dir="rtl">
        <Link href={profileHref} className="block overflow-x-hidden active:scale-[0.99]">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0 flex-1 text-right">
              <p className="break-words text-lg font-bold leading-tight text-[#001F3F]">{title}</p>
              {sitter.nanny_serial ? (
                <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{sitter.nanny_serial}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1 self-start">
              <SearchCardRatingBox sitter={sitter} />
              {sitter.identity_verified ? (
                <VerifiedUserBadge
                  size="xs"
                  stacked
                  className="justify-center overflow-hidden"
                  label={VERIFIED_IDENTITY_LABEL}
                />
              ) : null}
            </div>
          </div>
          <SearchCardFacts {...facts} />
          <SearchCardBio bio={sitter.bio} />
        </Link>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">{phone}</div>
          <Link
            href={profileHref}
            className="ms-auto inline-flex min-h-11 shrink-0 items-center text-xs font-semibold text-emerald-700"
          >
            פרופיל וחוות דעת
          </Link>
        </div>
      </div>
    </article>
  );
}
