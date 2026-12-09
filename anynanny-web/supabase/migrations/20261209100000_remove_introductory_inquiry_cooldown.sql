-- Remove the 24-hour wait before another introductory inquiry.
-- Replaces submit_introductory_inquiry as it stands after 20261206200000:
-- the shared daily cap, duplicate-open guard, block, and suspension checks stay.
-- A declined, cancelled, or expired inquiry does not delay the next inquiry.
-- Existing inquiry and message rows are left in place.
-- Does not change phone disclosure, submit_booking_request, or direct booking insert.
--
-- Rollback: restore public.submit_introductory_inquiry(uuid, text)
-- from 20261206200000_submit_booking_request.sql.

create or replace function public.submit_introductory_inquiry(
  p_sitter_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_existing uuid;
  v_stale uuid;
  v_id uuid;
  v_reason text;
  v_today date := (pg_catalog.now() at time zone 'Asia/Jerusalem')::date;
begin
  if v_parent is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized', 'inquiry_id', null);
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_parent and p.role = 'parent'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_parent', 'inquiry_id', null);
  end if;

  if p_sitter_id is null or p_sitter_id = v_parent or char_length(v_body) < 1 or char_length(v_body) > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'inquiry_id', null);
  end if;

  update public.introductory_inquiries
     set status = 'expired'
   where parent_id = v_parent
     and sitter_id = p_sitter_id
     and status = 'open'
     and expires_at <= pg_catalog.now()
  returning id into v_stale;

  if v_stale is not null then
    begin
      perform public.contact_events_write(
        'inquiry_expired',
        v_parent,
        p_sitter_id,
        null,
        'system',
        v_stale,
        null,
        'succeeded',
        null,
        't:expired:' || v_stale::text
      );
    exception
      when others then
        null;
    end;
  end if;

  if public.is_blocked_pair(v_parent, p_sitter_id) then
    v_reason := 'blocked';
  elsif public.is_account_suspended(v_parent) or public.is_account_suspended(p_sitter_id) then
    v_reason := 'suspended';
  elsif not exists (
    select 1
    from public.sitter_profiles sp
    join public.profiles sitter on sitter.id = sp.id
    where sp.id = p_sitter_id
      and coalesce(sp.is_public, false) = true
      and sp.onboarding_completed_at is not null
      and coalesce(sp.is_paused, false) = false
      and sitter.suspended_at is null
      and not public.is_account_suspended(p_sitter_id)
  ) then
    v_reason := 'sitter_not_found';
  elsif not public.sitter_accepts_parent_request(p_sitter_id, v_parent) then
    v_reason := 'unverified_parent';
  end if;

  select q.id
    into v_existing
  from public.introductory_inquiries q
  where q.parent_id = v_parent
    and q.sitter_id = p_sitter_id
    and q.status = 'open'
    and q.expires_at > pg_catalog.now();

  if v_reason is null and v_existing is not null then
    v_reason := 'duplicate_open';
  end if;

  if v_reason is null then
    perform public.lock_parent_daily_contact_requests(v_parent);
    if public.parent_daily_contact_request_count(v_parent) >= 8 then
      v_reason := 'daily_limit';
    end if;
  end if;

  if v_reason is not null then
    begin
      perform public.contact_events_write(
        'inquiry_submit_denied',
        v_parent,
        p_sitter_id,
        v_parent,
        'parent',
        v_existing,
        null,
        'denied',
        v_reason,
        case
          when v_reason = 'duplicate_open' and v_existing is not null then 't:duplicate_open:' || v_existing::text
          when v_reason = 'daily_limit' then 'd:' || to_char(v_today, 'YYYY-MM-DD')
          else 'd:' || to_char(pg_catalog.now() at time zone 'Asia/Jerusalem', 'YYYY-MM-DD')
        end
      );
    exception
      when others then
        null;
    end;
    return jsonb_build_object('ok', false, 'reason', v_reason, 'inquiry_id', v_existing);
  end if;

  begin
    insert into public.introductory_inquiries (parent_id, sitter_id, body)
    values (v_parent, p_sitter_id, v_body)
    returning id into v_id;
  exception
    when unique_violation then
      select q.id
        into v_existing
      from public.introductory_inquiries q
      where q.parent_id = v_parent
        and q.sitter_id = p_sitter_id
        and q.status = 'open';
      begin
        perform public.contact_events_write(
          'inquiry_submit_denied',
          v_parent,
          p_sitter_id,
          v_parent,
          'parent',
          v_existing,
          null,
          'denied',
          'duplicate_open',
          case
            when v_existing is not null then 't:duplicate_open:' || v_existing::text
            else null
          end
        );
      exception
        when others then
          null;
      end;
      return jsonb_build_object('ok', false, 'reason', 'duplicate_open', 'inquiry_id', v_existing);
  end;

  begin
    perform public.contact_events_write(
      'inquiry_submitted',
      v_parent,
      p_sitter_id,
      v_parent,
      'parent',
      v_id,
      null,
      'succeeded',
      null,
      'i:' || v_id::text
    );
  exception
    when others then
      null;
  end;

  return jsonb_build_object('ok', true, 'reason', null, 'inquiry_id', v_id, 'status', 'open');
end;
$$;

comment on function public.submit_introductory_inquiry(uuid, text) is
  'Creates one open inquiry for the signed-in parent. The daily cap is shared with new booking requests. A declined, cancelled, or expired inquiry does not delay the next inquiry. One open inquiry per pair remains.';

revoke all on function public.submit_introductory_inquiry(uuid, text) from public;
revoke all on function public.submit_introductory_inquiry(uuid, text) from anon;
revoke all on function public.submit_introductory_inquiry(uuid, text) from service_role;
grant execute on function public.submit_introductory_inquiry(uuid, text) to authenticated;

notify pgrst, 'reload schema';
