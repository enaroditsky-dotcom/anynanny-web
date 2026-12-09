-- Restore the introductory-inquiry notification text.
-- The committed function in 20261206180000 already contains UTF-8 Hebrew.
-- Applying that file through Windows PowerShell without UTF-8
-- (Get-Content without -Encoding utf8, or a non-UTF-8 client encoding)
-- stores the Hebrew literals as a different encoding. New inquiry rows then
-- keep that garbled title. This migration replaces the function from the
-- UTF-8 source and repairs only introductory_inquiry rows that are not
-- message previews. Other notification kinds are left unchanged.
--
-- Apply with a UTF-8 client. In the Supabase SQL editor, paste this file.
-- From PowerShell:
--   $env:PGCLIENTENCODING = 'UTF8'
--   & psql -v ON_ERROR_STOP=1 --set=client_encoding=UTF8 -f this-file.sql
-- Do not pipe Get-Content into psql.
--
-- Does not change phone disclosure, the daily cap, the cooldown removal,
-- or direct booking insert.
-- Rollback: restore public.introductory_inquiries_notify() from
-- 20261206180000_inquiry_cancel_cooldown_and_immediate_phone.sql.
-- Existing repaired titles can stay; they match that function.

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
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status = 'cancelled' then
    v_user := new.sitter_id;
    v_title := 'הפנייה בוטלה';
    v_body := 'ההורה ביטל את פניית ההיכרות.';
    v_key := new.id::text || ':cancelled';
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

  begin
    if tg_op = 'UPDATE'
       and old.status = 'open'
       and new.status is distinct from 'open' then
      update public.notifications
         set read_at = pg_catalog.now()
       where kind = 'introductory_inquiry'
         and read_at is null
         and dedupe_key = new.id::text;
    end if;
  exception
    when undefined_table or undefined_column then
      null;
  end;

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

update public.notifications as n
set
  title = repair.title,
  body = repair.body
from (
  select
    id,
    case payload->>'status'
      when 'cancelled' then 'הפנייה בוטלה'
      when 'acknowledged' then 'אושר יצירת קשר'
      when 'declined' then 'הפנייה נדחתה'
      when 'expired' then 'הפנייה פגה'
      when 'open' then 'פניית היכרות'
      else 'עדכון לפניית היכרות'
    end as title,
    case payload->>'status'
      when 'cancelled' then 'ההורה ביטל את פניית ההיכרות.'
      when 'acknowledged' then 'הבייביסיטרית אישרה יצירת קשר.'
      when 'declined' then 'הבייביסיטרית דחתה את הפנייה.'
      when 'expired' then 'הפנייה לא נענתה ופגה אחרי 72 שעות.'
      when 'open' then 'התקבלה פניית היכרות חדשה.'
      else 'יש עדכון לפניית ההיכרות.'
    end as body
  from public.notifications
  where kind = 'introductory_inquiry'
    and coalesce(dedupe_key, '') not like 'm:%'
) as repair
where n.id = repair.id
  and (
    n.title is distinct from repair.title
    or n.body is distinct from repair.body
  );

notify pgrst, 'reload schema';
