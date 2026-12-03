-- Parent-facing masked contact mobile.
-- Reads public.profiles.phone only after the existing public-sitter checks.
-- Returns 054-123-4*** for a valid Israeli mobile. The last three digits are not returned.
-- Missing, invalid, or paused profiles return null. Payout, referee, and auth phones are not read.
-- Does not change RLS, table grants, search arguments, or visibility rules.

create or replace function public.mask_israeli_contact_mobile(p_raw text)
returns text
language sql
immutable
security invoker
set search_path = pg_catalog
as $$
  with cleaned as (
    select regexp_replace(coalesce(p_raw, ''), '[^0-9]', '', 'g') as digits
  ),
  without_idd as (
    select case
      when digits ~ '^00' then regexp_replace(digits, '^00', '')
      else digits
    end as digits
    from cleaned
  ),
  local_digits as (
    select case
      when digits ~ '^972' then '0' || regexp_replace(substring(digits from 4), '^0+', '')
      when digits ~ '^5[0-9]{8}$' then '0' || digits
      else digits
    end as digits
    from without_idd
  )
  select case
    when digits ~ '^05[0-9]{8}$' then
      substring(digits from 1 for 3) || '-' ||
      substring(digits from 4 for 3) || '-' ||
      substring(digits from 7 for 1) || '***'
    else null
  end
  from local_digits;
$$;

comment on function public.mask_israeli_contact_mobile(text) is
  'Display mask for one stored Israeli contact mobile. Returns null unless the value is a 10-digit 05 number. Does not return the last three digits. Not granted to client roles.';

revoke all on function public.mask_israeli_contact_mobile(text) from public;
revoke all on function public.mask_israeli_contact_mobile(text) from anon;
revoke all on function public.mask_israeli_contact_mobile(text) from authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'revoke all on function public.mask_israeli_contact_mobile(text) from service_role';
  end if;
end $$;

create or replace function public.get_sitter_profile_public(target_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  spj jsonb;
  rt_avg numeric(4, 2);
  rt_count int;
  photo text;
  dn text;
  ln text;
  first_n text;
  last_n text;
  combined text;
  ay integer;
  show_full boolean;
  show_age_flag boolean;
  birth date;
  preferred_raw text;
  preferred_method text;
  identity_ok boolean;
  contact_mobile text;
begin
  if public.is_account_suspended(target_id) then
    return null::jsonb;
  end if;

  if auth.uid() is not null and public.is_blocked_pair(auth.uid(), target_id) then
    return null::jsonb;
  end if;

  select to_jsonb(sp)
    into spj
  from public.sitter_profiles sp
  where sp.id = target_id
    and coalesce(sp.is_public, false) = true
    and sp.onboarding_completed_at is not null;

  if spj is null then
    return null::jsonb;
  end if;

  select coalesce(
    (select nullif(trim(pr.avatar_url), '') from public.profiles pr where pr.id = target_id),
    (select nullif(trim(u.raw_user_meta_data->>'avatar_url'), '') from auth.users u where u.id = target_id)
  )
    into photo;

  select coalesce(pr.identity_verification_status, 'unverified') = 'verified'
    into identity_ok
  from public.profiles pr
  where pr.id = target_id;

  identity_ok := coalesce(identity_ok, false);

  contact_mobile := null;
  if coalesce((spj->>'is_paused')::boolean, false) = false then
    select nullif(trim(pr.phone), '')
      into contact_mobile
    from public.profiles pr
    where pr.id = target_id;
  end if;

  select
    avg(r.rating)::numeric(4, 2),
    count(*)::int
    into rt_avg, rt_count
  from public.ratings r
  where r.to_user_id = target_id
    and r.published_at is not null;

  first_n := nullif(trim(spj->>'first_name'), '');
  last_n := nullif(trim(spj->>'last_name'), '');
  combined := nullif(trim(concat_ws(' ', first_n, last_n)), '');

  show_full := coalesce((spj->>'show_full_name')::boolean, false);
  if show_full then
    dn := combined;
    ln := last_n;
  else
    dn := first_n;
    ln := null;
  end if;

  show_age_flag := coalesce((spj->>'show_age')::boolean, false);
  begin
    birth := nullif(spj->>'birth_date', '')::date;
  exception when others then
    birth := null;
  end;

  if show_age_flag and birth is not null then
    ay := extract(year from age(birth))::integer;
  else
    ay := null;
  end if;

  preferred_raw := lower(nullif(trim(spj->>'payout_preferred_method'), ''));
  preferred_method := case
    when preferred_raw in ('bit', 'paybox', 'bank', 'card', 'cash') then preferred_raw
    else null
  end;

  return jsonb_build_object(
    'id', (spj->>'id')::uuid,
    'first_name', first_n,
    'last_name', ln,
    'nanny_serial', nullif(trim(coalesce(spj->>'nanny_serial', spj->>'nanny_id_number')), ''),
    'display_name', dn,
    'age_years', ay,
    'languages', spj->'languages',
    'years_experience', nullif(spj->>'years_experience', '')::numeric,
    'bio', spj->>'bio',
    'hourly_rate_nis', nullif(spj->>'hourly_rate_nis', '')::numeric,
    'pricing_model', coalesce(nullif(trim(spj->>'pricing_model'), ''), 'hourly'),
    'package_price_nis', nullif(spj->>'package_price_nis', '')::numeric,
    'service_types', coalesce(
      case
        when jsonb_typeof(spj->'service_types') = 'array' then (
          select array_agg(x)
          from jsonb_array_elements_text(spj->'service_types') as t(x)
        )
        else null
      end,
      array['babysitter']::text[]
    ),
    'certifications', nullif(trim(spj->>'certifications'), ''),
    'citizenship_israeli', nullif(spj->>'citizenship_israeli', '')::boolean,
    'birth_country', nullif(trim(spj->>'birth_country'), ''),
    'aliyah_year', nullif(spj->>'aliyah_year', '')::numeric,
    'preferred_ages', spj->'preferred_ages',
    'has_car', coalesce((spj->>'has_car')::boolean, false),
    'working_cities', coalesce(
      case
        when jsonb_typeof(spj->'working_cities') = 'array' then (
          select coalesce(array_agg(x), '{}'::text[])
          from jsonb_array_elements_text(spj->'working_cities') as t(x)
        )
        else '{}'::text[]
      end,
      '{}'::text[]
    ),
    'homework_help', coalesce((spj->>'homework_help')::boolean, false),
    'light_cooking', coalesce((spj->>'light_cooking')::boolean, false),
    'updated_at', spj->>'updated_at',
    'is_public', coalesce((spj->>'is_public')::boolean, false),
    'avg_rating', coalesce(rt_avg, nullif(spj->>'avg_rating', '')::numeric),
    'rating_count', coalesce(rt_count, coalesce(nullif(spj->>'rating_count', '')::int, 0)),
    'avatar_url', photo,
    'identity_verified', coalesce(identity_ok, false),
    'masked_phone', public.mask_israeli_contact_mobile(contact_mobile),
    'payout_preferred_method', coalesce(
      case
        when preferred_method in ('bit', 'paybox', 'bank', 'card', 'cash') then preferred_method
        else null
      end,
      null
    )
  );
end;
$$;

comment on function public.get_sitter_profile_public(uuid) is
  'Public sitter profile JSON. Includes preferred receiving-method enum, identity_verified boolean, and masked_phone from profiles.phone. A paused profile stays visible with masked_phone null. Does not return payout phones or the last three digits. Hides suspended and mutually blocked sitters. last_name/display_name respect show_full_name.';

revoke all on function public.get_sitter_profile_public(uuid) from public;
revoke all on function public.get_sitter_profile_public(uuid) from anon;
grant execute on function public.get_sitter_profile_public(uuid) to authenticated;

create or replace function public.list_public_sitters_search(
  p_search_nanny_id text default null,
  p_start_time timestamptz default null,
  p_end_time timestamptz default null,
  p_min_years_experience int default 0,
  p_min_rating numeric default null,
  p_transport text default 'all',
  p_max_hourly_rate numeric default null,
  p_search_city text default null,
  p_service_type text default null,
  p_verified_only boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with filters as (
    select
      nullif(trim(p_search_nanny_id), '') as search_serial_raw,
      case
        when nullif(trim(p_search_nanny_id), '') is null then null::text
        when upper(regexp_replace(trim(p_search_nanny_id), '\s+', '', 'g')) ~ '^\d+$'
          then 'AN-' || upper(regexp_replace(trim(p_search_nanny_id), '\s+', '', 'g'))
        else upper(regexp_replace(trim(p_search_nanny_id), '\s+', '', 'g'))
      end as search_serial,
      p_start_time as range_start,
      coalesce(p_end_time, p_start_time + interval '4 hours') as range_end,
      greatest(coalesce(p_min_years_experience, 0), 0) as min_years,
      case
        when p_min_rating is null or p_min_rating <= 0 then null
        else p_min_rating
      end as min_rating,
      coalesce(nullif(trim(lower(p_transport)), ''), 'all') as transport_mode,
      case
        when p_max_hourly_rate is null or p_max_hourly_rate < 0 then null
        else greatest(p_max_hourly_rate, 0)
      end as max_rate,
      nullif(trim(p_search_city), '') as search_city,
      case lower(coalesce(nullif(trim(p_service_type), ''), 'babysitter'))
        when 'sitter' then 'babysitter'
        when 'babysitter' then 'babysitter'
        when 'sleep' then 'sleep_consultant'
        when 'sleep_consultant' then 'sleep_consultant'
        when 'lactation' then 'lactation_consultant'
        when 'lactation_consultant' then 'lactation_consultant'
        when 'doula' then 'doula'
        else 'babysitter'
      end as service_type,
      coalesce(p_verified_only, false) as verified_only
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sp.id,
        'nanny_serial', nullif(trim(sp.nanny_serial), ''),
        'first_name', nullif(trim(sp.first_name), ''),
        'last_name', case
          when coalesce(sp.show_full_name, false) then nullif(trim(sp.last_name), '')
          else null
        end,
        'display_name', case
          when coalesce(sp.show_full_name, false) then nullif(trim(concat_ws(
            ' ',
            nullif(trim(sp.first_name), ''),
            nullif(trim(sp.last_name), '')
          )), '')
          else nullif(trim(sp.first_name), '')
        end,
        'years_experience', sp.years_experience,
        'has_car', coalesce(sp.has_car, false),
        'working_cities', coalesce(sp.working_cities, '{}'::text[]),
        'bio', sp.bio,
        'hourly_rate_nis', sp.hourly_rate_nis,
        'pricing_model', coalesce(nullif(trim(sp.pricing_model), ''), 'hourly'),
        'package_price_nis', sp.package_price_nis,
        'service_types', coalesce(sp.service_types, array['babysitter']::text[]),
        'languages', sp.languages,
        'certifications', nullif(trim(sp.certifications), ''),
        'avg_rating', rt.avg_rating,
        'rating_count', coalesce(rt.rating_count, 0),
        'avatar_url', coalesce(
          nullif(trim(p.avatar_url), ''),
          nullif(trim(u.raw_user_meta_data->>'avatar_url'), '')
        ),
        'identity_verified', (coalesce(p.identity_verification_status, 'unverified') = 'verified'),
        'masked_phone', public.mask_israeli_contact_mobile(p.phone)
      )
      order by rt.avg_rating desc nulls last, rt.rating_count desc, sp.updated_at desc
    ),
    '[]'::jsonb
  )
  from public.sitter_profiles sp
  left join auth.users u on u.id = sp.id
  left join public.profiles p on p.id = sp.id
  left join lateral (
    select
      avg(r.rating)::numeric(4, 2) as avg_rating,
      count(*)::int as rating_count
    from public.ratings r
    where r.to_user_id = sp.id
      and r.published_at is not null
  ) rt on true
  cross join filters f
  where coalesce(sp.is_public, false) = true
    and sp.onboarding_completed_at is not null
    and coalesce(sp.is_paused, false) = false
    and p.suspended_at is null
    and (
      auth.uid() is null
      or not public.is_blocked_pair(auth.uid(), sp.id)
    )
    and (
      f.search_serial is null
      or upper(regexp_replace(trim(coalesce(sp.nanny_serial, '')), '\s+', '', 'g')) = f.search_serial
      or upper(regexp_replace(trim(coalesce(sp.nanny_id_number, '')), '\s+', '', 'g')) = f.search_serial
    )
    and (
      f.search_serial is not null
      or coalesce(sp.years_experience, 0) >= f.min_years
    )
    and (
      f.search_serial is not null
      or f.min_rating is null
      or coalesce(rt.avg_rating, 0) >= f.min_rating
    )
    and (
      f.search_serial is not null
      or f.transport_mode = 'all'
      or (f.transport_mode in ('self', 'car', 'עצמאית') and coalesce(sp.has_car, false) = true)
      or (f.transport_mode in ('taxi', 'needs_taxi', 'מונית') and coalesce(sp.has_car, false) = false)
    )
    and (
      f.search_serial is not null
      or f.max_rate is null
      or (
        coalesce(nullif(trim(sp.pricing_model), ''), 'hourly') = 'package'
        and (sp.package_price_nis is null or sp.package_price_nis <= f.max_rate)
      )
      or (
        coalesce(nullif(trim(sp.pricing_model), ''), 'hourly') <> 'package'
        and (sp.hourly_rate_nis is null or sp.hourly_rate_nis <= f.max_rate)
      )
    )
    and (
      f.search_serial is not null
      or f.search_city is null
      or coalesce(sp.working_cities, '{}'::text[]) @> array[f.search_city]::text[]
    )
    and (
      f.search_serial is not null
      or coalesce(sp.service_types, array['babysitter']::text[]) @> array[f.service_type]::text[]
    )
    and (
      f.range_start is null
      or f.range_end is null
      or public.sitter_window_is_available(sp.id, f.range_start, f.range_end)
    )
    and (
      not f.verified_only
      or p.identity_verification_status = 'verified'
    )
$$;

comment on function public.list_public_sitters_search(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean
) is
  'Public sitter discovery. Optional p_verified_only AND-filters profiles.identity_verification_status = verified. Returns identity_verified and masked_phone from profiles.phone. Does not return payout phones, the last three digits, identity documents, ID numbers, or KYC metadata.';

revoke all on function public.list_public_sitters_search(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean
) from public;
revoke all on function public.list_public_sitters_search(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean
) from anon;
grant execute on function public.list_public_sitters_search(
  text, timestamptz, timestamptz, int, numeric, text, numeric, text, text, boolean
) to authenticated;

notify pgrst, 'reload schema';
