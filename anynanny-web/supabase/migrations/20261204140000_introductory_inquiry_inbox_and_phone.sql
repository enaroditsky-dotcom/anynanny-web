-- Introductory inquiry inbox, notifications, and granted phone disclosure.
-- Depends on 20261202160000. Does not grant table access.
-- Does not change booking functions or the public masked-phone RPCs.
-- reveal_granted_contact_phone returns profiles.phone only when
-- contact_phone_access_state already grants access. Pending, declined,
-- expired, blocked, and suspended callers receive no digits.

create or replace function public.respond_introductory_inquiry(
  p_inquiry_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.introductory_inquiries%rowtype;
  v_status text;
  v_event text;
begin
  if v_actor is null or p_inquiry_id is null or p_decision not in ('acknowledge', 'decline') then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select *
    into v_row
  from public.introductory_inquiries q
  where q.id = p_inquiry_id
    and q.sitter_id = v_actor;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_participant');
  end if;

  if v_row.status is distinct from 'open' then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'status', v_row.status);
  end if;

  if v_row.expires_at <= pg_catalog.now() then
    return jsonb_build_object('ok', false, 'reason', 'expired', 'status', 'expired');
  end if;

  v_status := case p_decision when 'acknowledge' then 'acknowledged' else 'declined' end;
  v_event := case p_decision when 'acknowledge' then 'inquiry_acknowledged' else 'inquiry_declined' end;

  update public.introductory_inquiries
     set status = v_status
   where id = v_row.id
     and status = 'open'
     and expires_at > pg_catalog.now();

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  begin
    perform public.contact_events_write(
      v_event,
      v_row.parent_id,
      v_row.sitter_id,
      v_actor,
      'sitter',
      v_row.id,
      null,
      'succeeded',
      null,
      't:' || p_decision || ':' || v_row.id::text
    );
  exception
    when others then
      null;
  end;

  return jsonb_build_object('ok', true, 'reason', null, 'inquiry_id', v_row.id, 'status', v_status);
end;
$$;

comment on function public.respond_introductory_inquiry(uuid, text) is
  'Sitter-only. acknowledge = מאשרת יצירת קשר. decline = דוחה את הפנייה. Only from open, and only before expires_at. Does not create a booking.';

revoke all on function public.respond_introductory_inquiry(uuid, text) from public;
revoke all on function public.respond_introductory_inquiry(uuid, text) from anon;
revoke all on function public.respond_introductory_inquiry(uuid, text) from service_role;
grant execute on function public.respond_introductory_inquiry(uuid, text) to authenticated;

create or replace function public.list_my_inquiries()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select
          q.id,
          case
            when q.status = 'open' and q.expires_at <= pg_catalog.now() then 'expired'
            else q.status
          end as status,
          q.body,
          q.created_at,
          q.expires_at,
          q.sitter_acted_at,
          q.parent_id,
          q.sitter_id,
          case
            when auth.uid() = q.sitter_id then 'sitter'
            else 'parent'
          end as viewer_role,
          case
            when auth.uid() = q.sitter_id then nullif(btrim(parent_profile.first_name), '')
            else nullif(btrim(sp.first_name), '')
          end as counterpart_name
        from public.introductory_inquiries q
        left join public.sitter_profiles sp on sp.id = q.sitter_id
        left join public.profiles parent_profile on parent_profile.id = q.parent_id
        where auth.uid() is not null
          and (q.parent_id = auth.uid() or q.sitter_id = auth.uid())
          and not public.is_blocked_pair(q.parent_id, q.sitter_id)
          and not public.is_account_suspended(auth.uid())
      ) x
    ),
    '[]'::jsonb
  );
$$;

comment on function public.list_my_inquiries() is
  'Inquiries for the signed-in parent or sitter. No phone number. An open row past expires_at is reported as expired.';

revoke all on function public.list_my_inquiries() from public;
revoke all on function public.list_my_inquiries() from anon;
revoke all on function public.list_my_inquiries() from service_role;
grant execute on function public.list_my_inquiries() to authenticated;

create or replace function public.reveal_granted_contact_phone(p_sitter_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_state jsonb;
  v_phone text;
  v_digits text;
begin
  v_state := public.contact_phone_access_state(p_sitter_id);
  if coalesce((v_state->>'granted')::boolean, false) is not true then
    return jsonb_build_object(
      'ok', false,
      'phone', null,
      'reason', coalesce(v_state->>'reason', 'none')
    );
  end if;

  select nullif(btrim(pr.phone), '')
    into v_phone
  from public.profiles pr
  where pr.id = p_sitter_id;

  v_digits := regexp_replace(coalesce(v_phone, ''), '[^0-9]', '', 'g');
  if v_digits like '00%' then
    v_digits := substring(v_digits from 3);
  end if;
  if v_digits like '972%' then
    v_digits := '0' || regexp_replace(substring(v_digits from 4), '^0+', '');
  end if;
  if v_digits ~ '^5[0-9]{8}$' then
    v_digits := '0' || v_digits;
  end if;
  if v_digits !~ '^05[0-9]{8}$' then
    return jsonb_build_object('ok', false, 'phone', null, 'reason', 'unavailable');
  end if;

  return jsonb_build_object('ok', true, 'phone', v_digits, 'reason', v_state->>'reason');
end;
$$;

comment on function public.reveal_granted_contact_phone(uuid) is
  'Returns the sitter profiles.phone only when contact_phone_access_state grants it. Never reads payout phones.';

revoke all on function public.reveal_granted_contact_phone(uuid) from public;
revoke all on function public.reveal_granted_contact_phone(uuid) from anon;
revoke all on function public.reveal_granted_contact_phone(uuid) from service_role;
grant execute on function public.reveal_granted_contact_phone(uuid) to authenticated;

create or replace function public.introductory_inquiries_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_body text;
  v_key text;
  v_user uuid;
begin
  if to_regprocedure('public.create_canonical_notification(uuid,text,text,text,jsonb,text)') is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_user := new.sitter_id;
    v_title := 'פניית היכרות';
    v_body := 'התקבלה פניית היכרות חדשה.';
    v_key := new.id::text;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    v_user := new.parent_id;
    v_key := new.id::text || ':' || new.status;
    v_title := case new.status
      when 'acknowledged' then 'אושר יצירת קשר'
      when 'declined' then 'הפנייה נדחתה'
      when 'expired' then 'הפנייה פגה'
      else 'עדכון לפניית היכרות'
    end;
    v_body := case new.status
      when 'acknowledged' then 'הבייביסיטרית אישרה יצירת קשר.'
      when 'declined' then 'הבייביסיטרית דחתה את הפנייה.'
      when 'expired' then 'הפנייה לא נענתה ופגה אחרי 72 שעות.'
      else 'יש עדכון לפניית ההיכרות.'
    end;
  else
    return new;
  end if;

  perform public.create_canonical_notification(
    v_user,
    'introductory_inquiry',
    v_title,
    v_body,
    jsonb_build_object(
      'inquiry_id', new.id,
      'parent_id', new.parent_id,
      'sitter_id', new.sitter_id,
      'status', case
        when new.status = 'open' and new.expires_at <= pg_catalog.now() then 'expired'
        else new.status
      end
    ),
    v_key
  );
  return new;
end;
$$;

revoke all on function public.introductory_inquiries_notify() from public;
revoke all on function public.introductory_inquiries_notify() from anon;
revoke all on function public.introductory_inquiries_notify() from authenticated;
revoke all on function public.introductory_inquiries_notify() from service_role;

drop trigger if exists introductory_inquiries_notify on public.introductory_inquiries;
create trigger introductory_inquiries_notify
  after insert or update of status on public.introductory_inquiries
  for each row
  execute function public.introductory_inquiries_notify();
