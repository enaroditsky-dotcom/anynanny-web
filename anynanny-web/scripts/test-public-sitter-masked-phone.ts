import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { displayableMaskedPhone } from "../lib/sitter/masked-phone-display";
import { normalizeSitterProfilePublic } from "../lib/sitter/fetch-parent-sitter-profile";
import { normalizePublicSearchCard } from "../lib/sitter/public-search-card";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

/** Contract mirror of public.mask_israeli_contact_mobile. Test-only; not used by the app. */
function expectedMask(raw: string | null | undefined): string | null {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("972")) digits = `0${digits.slice(3).replace(/^0+/, "")}`;
  if (/^5\d{8}$/.test(digits)) digits = `0${digits}`;
  if (!/^05\d{8}$/.test(digits)) return null;
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 7)}***`;
}

const migration = read("supabase/migrations/20261203200000_public_sitter_masked_contact_phone.sql");
const profileFn = migration.slice(
  migration.indexOf("create or replace function public.get_sitter_profile_public"),
  migration.indexOf("create or replace function public.list_public_sitters_search")
);
const searchFn = migration.slice(migration.lastIndexOf("create or replace function public.list_public_sitters_search("));
const profileReturn = profileFn.slice(profileFn.indexOf("return jsonb_build_object("));
const searchProjection = searchFn.slice(
  searchFn.indexOf("jsonb_build_object("),
  searchFn.indexOf("order by rt.avg_rating")
);
const maskFn = migration.slice(
  migration.indexOf("create or replace function public.mask_israeli_contact_mobile"),
  migration.indexOf("comment on function public.mask_israeli_contact_mobile")
);

assert.match(maskFn, /security invoker/);
assert.match(maskFn, /set search_path = pg_catalog/);
assert.match(maskFn, /substring\(digits from 1 for 3\)/);
assert.match(maskFn, /substring\(digits from 4 for 3\)/);
assert.match(maskFn, /substring\(digits from 7 for 1\) \|\| '\*\*\*'/);
assert.match(maskFn, /\^05\[0-9\]\{8\}\$/);
assert.match(migration, /revoke all on function public\.mask_israeli_contact_mobile\(text\) from public/);
assert.match(migration, /revoke all on function public\.mask_israeli_contact_mobile\(text\) from anon/);
assert.match(migration, /revoke all on function public\.mask_israeli_contact_mobile\(text\) from authenticated/);
assert.match(migration, /revoke all on function public\.mask_israeli_contact_mobile\(text\) from service_role/);
assert.doesNotMatch(migration, /grant execute on function public\.mask_israeli_contact_mobile/);

assert.match(profileFn, /coalesce\(sp\.is_public, false\) = true/);
assert.match(profileFn, /sp\.onboarding_completed_at is not null/);
assert.match(profileFn, /public\.is_account_suspended\(target_id\)/);
assert.match(profileFn, /public\.is_blocked_pair\(auth\.uid\(\), target_id\)/);
assert.match(profileFn, /select nullif\(trim\(pr\.phone\), ''\)/);
assert.match(profileFn, /coalesce\(\(spj->>'is_paused'\)::boolean, false\) = false/);
assert.match(profileFn, /contact_mobile := null/);
assert.doesNotMatch(
  profileFn.slice(profileFn.indexOf("where sp.id = target_id"), profileFn.indexOf("if spj is null")),
  /is_paused/
);
assert.match(profileReturn, /'masked_phone',\s*public\.mask_israeli_contact_mobile\(contact_mobile\)/);
assert.doesNotMatch(profileReturn, /'phone'/);
assert.doesNotMatch(profileFn, /payout_bit_phone|payout_paybox_phone|referee_phone/);

assert.match(searchFn, /p_verified_only boolean default false/);
assert.match(searchFn, /coalesce\(sp\.is_public, false\) = true/);
assert.match(searchFn, /sp\.onboarding_completed_at is not null/);
assert.match(searchFn, /coalesce\(sp\.is_paused, false\) = false/);
assert.match(searchFn, /p\.suspended_at is null/);
assert.match(searchFn, /public\.is_blocked_pair\(auth\.uid\(\), sp\.id\)/);
assert.match(searchFn, /not f\.verified_only/);
assert.match(searchProjection, /'masked_phone',\s*public\.mask_israeli_contact_mobile\(p\.phone\)/);
assert.doesNotMatch(searchProjection, /'phone'/);
assert.doesNotMatch(searchFn, /payout_bit_phone|payout_paybox_phone|referee_phone|auth\.users\.phone|u\.phone/);

assert.match(migration, /revoke all on function public\.get_sitter_profile_public\(uuid\) from anon/);
assert.match(migration, /grant execute on function public\.get_sitter_profile_public\(uuid\) to authenticated/);
assert.match(
  migration,
  /grant execute on function public\.list_public_sitters_search\(\s*text,\s*timestamptz,\s*timestamptz,\s*int,\s*numeric,\s*text,\s*numeric,\s*text,\s*text,\s*boolean\s*\) to authenticated/
);
assert.doesNotMatch(migration, /grant execute on function public\.get_sitter_profile_public\(uuid\) to anon/);
assert.doesNotMatch(migration, /grant execute on function public\.list_public_sitters_search\([\s\S]*\) to anon/);

const validCases: Array<[string, string]> = [
  ["0501234567", "050-123-4***"],
  ["050-123-4567", "050-123-4***"],
  ["+972501234567", "050-123-4***"],
  ["972501234567", "050-123-4***"],
  ["501234567", "050-123-4***"]
];
for (const [input, expected] of validCases) {
  const masked = expectedMask(input);
  assert.equal(masked, expected);
  assert.equal(masked?.endsWith("***"), true);
  assert.equal(masked?.includes(input.replace(/\D/g, "").slice(-3)), false);
  assert.equal(displayableMaskedPhone(masked), expected);
}

for (const invalid of ["", "   ", "123", "0212345678", "050123456", "05012345678", "not-a-phone"]) {
  assert.equal(expectedMask(invalid), null);
  assert.equal(displayableMaskedPhone(invalid), null);
}
assert.equal(expectedMask(null), null);
assert.equal(displayableMaskedPhone("050-123-4567"), null);
assert.equal(displayableMaskedPhone("0501234567"), null);

const sitterId = "11111111-1111-4111-8111-111111111111";
const fullTail = "567";
const searchCard = normalizePublicSearchCard({
  id: sitterId,
  display_name: "נועה",
  masked_phone: "050-123-4***",
  phone: "0501234567",
  payout_bit_phone: "0509999888",
  payout_paybox_phone: "0507777666"
});
assert.equal(searchCard?.masked_phone, "050-123-4***");
assert.equal(JSON.stringify(searchCard).includes(fullTail), false);
assert.equal(JSON.stringify(searchCard).includes("9999888"), false);
assert.equal(JSON.stringify(searchCard).includes("7777666"), false);
assert.equal("phone" in (searchCard ?? {}), false);

const profile = normalizeSitterProfilePublic(
  {
    id: sitterId,
    display_name: "נועה",
    masked_phone: "050-123-4***",
    phone: "0501234567",
    payout_bit_phone: "0509999888"
  },
  sitterId
);
assert.equal(profile.masked_phone, "050-123-4***");
assert.equal(JSON.stringify(profile).includes(fullTail), false);
assert.equal(JSON.stringify(profile).includes("9999888"), false);

const leaked = normalizePublicSearchCard({
  id: sitterId,
  display_name: "נועה",
  masked_phone: "050-123-4567"
});
assert.equal(leaked?.masked_phone, null);
const missing = normalizeSitterProfilePublic({ id: sitterId, masked_phone: null }, sitterId);
assert.equal(missing.masked_phone, null);

const searchSrc = read("components/sitter/public-sitter-search-card.tsx");
const profilePage = read("app/parent/sitter/[sitterId]/page.tsx");
const api = read("app/api/parent/sitter/[id]/public/route.ts");
assert.match(searchSrc, /maskedPhone=\{sitter\.masked_phone \?\? null\}/);
assert.match(profilePage, /maskedPhone: profile\.masked_phone \?\? null/);
assert.match(profilePage, /\/api\/parent\/inquiries/);
assert.match(profilePage, /contact-phone/);
assert.match(api, /profile\.role !== "parent"/);
assert.match(api, /get_sitter_profile_public/);
assert.doesNotMatch(searchSrc, /tel:|wa\.me|whatsapp/);
assert.doesNotMatch(profilePage, /tel:|wa\.me|whatsapp/);
assert.match(read("components/parent/parent-sitter-profile-card.tsx"), /תיאום משמרת/);
assert.match(read("components/parent/parent-sitter-profile-card.tsx"), /פניית היכרות/);
assert.doesNotMatch(read("components/parent/parent-sitter-profile-card.tsx"), /תהיה זמינה בקרוב/);

console.log("public sitter masked phone checks passed");
