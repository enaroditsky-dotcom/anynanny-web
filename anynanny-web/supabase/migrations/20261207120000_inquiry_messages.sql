-- Introductory inquiry threads.
-- Does not alter public.messages or booking-chat policies.
-- Does not replace submit_introductory_inquiry. The first message is written by
-- an AFTER INSERT trigger, so a later replacement of that function still seeds
-- the thread in the same transaction.
-- Does not read or write phone numbers, including Bit and PayBox payout numbers.
-- Do not apply this file to Production or Staging in this phase.
--
-- Expiration: introductory_inquiries_before_write allows a status change only
-- while the row is open. An acknowledged inquiry cannot become expired.
-- expires_at still passes, and the row stays acknowledged and writable.
-- An open row at or after expires_at is read-only even before its status
-- column is updated. Declined, cancelled, and expired rows are read-only.
-- History remains readable by the two participants unless a block or
-- suspension applies.

create table if not exists public.inquiry_messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.introductory_inquiries (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default pg_catalog.now(),
  read_at timestamptz,
  constraint inquiry_messages_content_len check (char_length(btrim(content)) between 1 and 1000)
);

comment on table public.inquiry_messages is
  'Messages for one introductory inquiry. The seed row uses the inquiry id as its message id. Booking chat remains in public.messages. No phone numbers are stored here.';

create index if not exists inquiry_messages_inquiry_created_idx
  on public.inquiry_messages (inquiry_id, created_at);

create index if not exists inquiry_messages_unread_idx
  on public.inquiry_messages (inquiry_id)
  where read_at is null;

alter table public.inquiry_messages enable row level security;

revoke all on table public.inquiry_messages from public;
revoke all on table public.inquiry_messages from anon;
revoke all on table public.inquiry_messages from authenticated;
revoke all on table public.inquiry_messages from service_role;
grant select on table public.inquiry_messages to authenticated;

-- Writes go through security definer functions. There is no insert, update,
-- or delete policy, and those privileges are revoked above.
-- introductory_inquiries grants nothing to authenticated, so the select
-- policy cannot read that table directly. The check runs as the function
-- owner and returns only a boolean.

create or replace function public.inquiry_message_row_visible(p_inquiry_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $fn$
begin
  return exists (
    select 1
    from public.introductory_inquiries q
    where q.id = p_inquiry_id
      and (
        q.parent_id = (select auth.uid())
        or q.sitter_id = (select auth.uid())
      )
      and not public.is_blocked_pair(q.parent_id, q.sitter_id)
      and not public.is_account_suspended((select auth.uid()))
      and not public.is_account_suspended(q.parent_id)
      and not public.is_account_suspended(q.sitter_id)
  );
end;
$fn$;

comment on function public.inquiry_message_row_visible(uuid) is
  'True when the signed-in user may read one inquiry thread. Does not return message text, names, or phone numbers.';

revoke all on function public.inquiry_message_row_visible(uuid) from public;
revoke all on function public.inquiry_message_row_visible(uuid) from anon;
revoke all on function public.inquiry_message_row_visible(uuid) from authenticated;
revoke all on function public.inquiry_message_row_visible(uuid) from service_role;
grant execute on function public.inquiry_message_row_visible(uuid) to authenticated;

drop policy if exists inquiry_messages_select_participant on public.inquiry_messages;
create policy inquiry_messages_select_participant
  on public.inquiry_messages
  for select
  to authenticated
  using (public.inquiry_message_row_visible(inquiry_id));

create or replace function public.inquiry_participant_state(p_inquiry_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  v_actor uuid := auth.uid();
  v_row public.introductory_inquiries%rowtype;
  v_status text;
begin
  if v_actor is null or p_inquiry_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authorized');
  end if;

  select *
    into v_row
  from public.introductory_inquiries q
  where q.id = p_inquiry_id;

  if not found or (v_row.parent_id <> v_actor and v_row.sitter_id <> v_actor) then
    return jsonb_build_object('ok', false, 'reason', 'not_participant');
  end if;

  if public.is_blocked_pair(v_row.parent_id, v_row.sitter_id) then
    return jsonb_build_object('ok', false, 'reason', 'blocked');
  end if;

  if public.is_account_suspended(v_actor)
     or public.is_account_suspended(v_row.parent_id)
     or public.is_account_suspended(v_row.sitter_id) then
    return jsonb_build_object('ok', false, 'reason', 'suspended');
  end if;

  v_status := case
    when v_row.status = 'open' and v_row.expires_at <= pg_catalog.now() then 'expired'
    else v_row.status
  end;

  return jsonb_build_object(
    'ok', true,
    'reason', null,
    'status', v_status,
    'parent_id', v_row.parent_id,
    'sitter_id', v_row.sitter_id,
    'writable', v_status in ('open', 'acknowledged')
  );
end;
$fn$;

comment on function public.inquiry_participant_state(uuid) is
  'Participant gate for one inquiry thread. Acknowledged stays writable after expires_at because that status cannot transition to expired. Open rows past expires_at are reported as expired. Does not return message text or phone numbers.';

revoke all on function public.inquiry_participant_state(uuid) from public;
revoke all on function public.inquiry_participant_state(uuid) from anon;
revoke all on function public.inquiry_participant_state(uuid) from authenticated;
revoke all on function public.inquiry_participant_state(uuid) from service_role;

create or replace function public.inquiry_messages_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_row public.introductory_inquiries%rowtype;
  v_status text;
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.inquiry_id is distinct from old.inquiry_id
       or new.sender_id is distinct from old.sender_id
       or new.content is distinct from old.content
       or new.created_at is distinct from old.created_at
    then
      raise exception 'inquiry message identity columns are immutable'
        using errcode = 'P0001';
    end if;
    return new;
  end if;

  new.content := btrim(new.content);

  select *
    into v_row
  from public.introductory_inquiries q
  where q.id = new.inquiry_id;

  if not found or (v_row.parent_id <> new.sender_id and v_row.sitter_id <> new.sender_id) then
    raise exception 'inquiry message sender must be a participant'
      using errcode = 'P0001';
  end if;

  -- The seed copies the inquiry text and uses the inquiry id. Closed,
  -- blocked, or suspended history can still be stored. Replies cannot.
  if new.id = new.inquiry_id then
    if new.sender_id <> v_row.parent_id or btrim(new.content) is distinct from btrim(v_row.body) then
      raise exception 'inquiry seed message does not match the inquiry'
        using errcode = 'P0001';
    end if;
    return new;
  end if;

  if public.is_blocked_pair(v_row.parent_id, v_row.sitter_id)
     or public.is_account_suspended(v_row.parent_id)
     or public.is_account_suspended(v_row.sitter_id) then
    raise exception 'inquiry message is not allowed'
      using errcode = 'P0001';
  end if;

  v_status := case
    when v_row.status = 'open' and v_row.expires_at <= pg_catalog.now() then 'expired'
    else v_row.status
  end;

  if v_status not in ('open', 'acknowledged') then
    raise exception 'inquiry thread is read-only'
      using errcode = 'P0001';
  end if;

  return new;
end;
$fn$;

revoke all on function public.inquiry_messages_before_write() from public;
revoke all on function public.inquiry_messages_before_write() from anon;
revoke all on function public.inquiry_messages_before_write() from authenticated;
revoke all on function public.inquiry_messages_before_write() from service_role;

drop trigger if exists inquiry_messages_before_write on public.inquiry_messages;
create trigger inquiry_messages_before_write
  before insert or update on public.inquiry_messages
  for each row
  execute function public.inquiry_messages_before_write();

create or replace function public.inquiry_messages_seed()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  insert into public.inquiry_messages (id, inquiry_id, sender_id, content, created_at)
  values (new.id, new.id, new.parent_id, new.body, new.created_at)
  on conflict (id) do nothing;
  return new;
end;
$fn$;

comment on function public.inquiry_messages_seed() is
  'Stores the inquiry text as the first message. The message id is the inquiry id, so a repeat cannot create a second seed.';

revoke all on function public.inquiry_messages_seed() from public;
revoke all on function public.inquiry_messages_seed() from anon;
revoke all on function public.inquiry_messages_seed() from authenticated;
revoke all on function public.inquiry_messages_seed() from service_role;

drop trigger if exists inquiry_messages_seed on public.introductory_inquiries;
create trigger inquiry_messages_seed
  after insert on public.introductory_inquiries
  for each row
  execute function public.inquiry_messages_seed();

create or replace function public.inquiry_messages_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_parent uuid;
  v_sitter uuid;
  v_status text;
  v_expires timestamptz;
  v_recipient uuid;
  v_preview text;
  v_effective text;
begin
  if new.id = new.inquiry_id then
    return new;
  end if;

  if to_regprocedure('public.create_canonical_notification(uuid,text,text,text,jsonb,text)') is null then
    return new;
  end if;

  select q.parent_id, q.sitter_id, q.status, q.expires_at
    into v_parent, v_sitter, v_status, v_expires
  from public.introductory_inquiries q
  where q.id = new.inquiry_id;

  if not found then
    return new;
  end if;

  if new.sender_id = v_parent then
    v_recipient := v_sitter;
  elsif new.sender_id = v_sitter then
    v_recipient := v_parent;
  else
    return new;
  end if;

  if v_recipient is null or v_recipient = new.sender_id then
    return new;
  end if;

  v_preview := left(btrim(new.content), 80);
  if char_length(btrim(new.content)) > 80 then
    v_preview := v_preview || '…';
  end if;

  v_effective := case
    when v_status = 'open' and v_expires <= pg_catalog.now() then 'expired'
    else v_status
  end;

  begin
    perform public.create_canonical_notification(
      v_recipient,
      'introductory_inquiry',
      'הודעה חדשה בפניית היכרות',
      v_preview,
      jsonb_build_object(
        'inquiry_id', new.inquiry_id,
        'message_id', new.id,
        'sender_id', new.sender_id,
        'parent_id', v_parent,
        'sitter_id', v_sitter,
        'status', v_effective
      ),
      'm:' || new.id::text
    );
  exception
    when others then
      null;
  end;

  return new;
end;
$fn$;

revoke all on function public.inquiry_messages_notify() from public;
revoke all on function public.inquiry_messages_notify() from anon;
revoke all on function public.inquiry_messages_notify() from authenticated;
revoke all on function public.inquiry_messages_notify() from service_role;

drop trigger if exists inquiry_messages_notify on public.inquiry_messages;
create trigger inquiry_messages_notify
  after insert on public.inquiry_messages
  for each row
  execute function public.inquiry_messages_notify();

insert into public.inquiry_messages (id, inquiry_id, sender_id, content, created_at)
select q.id, q.id, q.parent_id, q.body, q.created_at
from public.introductory_inquiries q
where char_length(btrim(q.body)) between 1 and 1000
  and not exists (
    select 1 from public.inquiry_messages m where m.id = q.id
  )
on conflict (id) do nothing;

create or replace function public.list_inquiry_messages(p_inquiry_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  v_state jsonb;
  v_messages jsonb;
begin
  v_state := public.inquiry_participant_state(p_inquiry_id);
  if coalesce((v_state->>'ok')::boolean, false) is not true then
    return jsonb_build_object(
      'ok', false,
      'reason', coalesce(v_state->>'reason', 'not_authorized'),
      'status', null,
      'writable', false,
      'messages', '[]'::jsonb
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'inquiry_id', m.inquiry_id,
        'sender_id', m.sender_id,
        'content', m.content,
        'created_at', m.created_at,
        'read_at', m.read_at
      )
      order by m.created_at, m.id
    ),
    '[]'::jsonb
  )
    into v_messages
  from public.inquiry_messages m
  where m.inquiry_id = p_inquiry_id;

  return jsonb_build_object(
    'ok', true,
    'reason', null,
    'status', v_state->>'status',
    'writable', coalesce((v_state->>'writable')::boolean, false),
    'messages', v_messages
  );
end;
$fn$;

comment on function public.list_inquiry_messages(uuid) is
  'Messages for one inquiry when the signed-in user is a participant and the pair is not blocked or suspended. Does not return phone numbers.';

revoke all on function public.list_inquiry_messages(uuid) from public;
revoke all on function public.list_inquiry_messages(uuid) from anon;
revoke all on function public.list_inquiry_messages(uuid) from service_role;
grant execute on function public.list_inquiry_messages(uuid) to authenticated;

create or replace function public.send_inquiry_message(p_inquiry_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_actor uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_state jsonb;
  v_id uuid;
begin
  v_state := public.inquiry_participant_state(p_inquiry_id);
  if coalesce((v_state->>'ok')::boolean, false) is not true then
    return jsonb_build_object(
      'ok', false,
      'reason', coalesce(v_state->>'reason', 'not_authorized'),
      'message_id', null
    );
  end if;

  if coalesce((v_state->>'writable')::boolean, false) is not true then
    return jsonb_build_object(
      'ok', false,
      'reason', coalesce(v_state->>'status', 'read_only'),
      'message_id', null
    );
  end if;

  if char_length(v_body) < 1 or char_length(v_body) > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid', 'message_id', null);
  end if;

  insert into public.inquiry_messages (inquiry_id, sender_id, content)
  values (p_inquiry_id, v_actor, v_body)
  returning id into v_id;

  return jsonb_build_object(
    'ok', true,
    'reason', null,
    'message_id', v_id,
    'inquiry_id', p_inquiry_id,
    'sender_id', v_actor,
    'content', v_body
  );
end;
$fn$;

comment on function public.send_inquiry_message(uuid, text) is
  'Reply from the parent or sitter. Open inquiries are writable until expires_at. Acknowledged inquiries stay writable after expires_at. Declined, cancelled, and expired inquiries are read-only. Block and suspension deny the reply. Does not write phone numbers.';

revoke all on function public.send_inquiry_message(uuid, text) from public;
revoke all on function public.send_inquiry_message(uuid, text) from anon;
revoke all on function public.send_inquiry_message(uuid, text) from service_role;
grant execute on function public.send_inquiry_message(uuid, text) to authenticated;

create or replace function public.mark_inquiry_messages_read(p_inquiry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_actor uuid := auth.uid();
  v_state jsonb;
  v_count integer;
begin
  v_state := public.inquiry_participant_state(p_inquiry_id);
  if coalesce((v_state->>'ok')::boolean, false) is not true then
    return jsonb_build_object(
      'ok', false,
      'reason', coalesce(v_state->>'reason', 'not_authorized'),
      'updated', 0
    );
  end if;

  update public.inquiry_messages
     set read_at = pg_catalog.now()
   where inquiry_id = p_inquiry_id
     and sender_id <> v_actor
     and read_at is null;

  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'reason', null, 'updated', v_count);
end;
$fn$;

comment on function public.mark_inquiry_messages_read(uuid) is
  'Marks the other participant''s inquiry messages read for the signed-in participant. Does not change message text.';

revoke all on function public.mark_inquiry_messages_read(uuid) from public;
revoke all on function public.mark_inquiry_messages_read(uuid) from anon;
revoke all on function public.mark_inquiry_messages_read(uuid) from service_role;
grant execute on function public.mark_inquiry_messages_read(uuid) to authenticated;

alter table public.inquiry_messages replica identity full;

do $pub$
begin
  if to_regclass('public.inquiry_messages') is not null
     and exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'inquiry_messages'
     ) then
    execute 'alter publication supabase_realtime add table public.inquiry_messages';
  end if;
exception
  when undefined_object then null;
  when duplicate_object then null;
end
$pub$;

create or replace function public.list_my_inquiries()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_agg(
        to_jsonb(x) order by coalesce(x.last_message_at, x.created_at) desc
      )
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
          end as counterpart_name,
          case
            when auth.uid() = q.sitter_id then coalesce(
              nullif(btrim(parent_profile.parent_serial), ''),
              nullif(btrim(parent_profile.public_id), '')
            )
            else nullif(btrim(sp.nanny_serial), '')
          end as counterpart_public_id,
          last_msg.created_at as last_message_at,
          last_msg.preview as last_message_preview,
          exists (
            select 1
            from public.inquiry_messages unread_message
            where unread_message.inquiry_id = q.id
              and unread_message.sender_id is distinct from auth.uid()
              and unread_message.read_at is null
          ) as unread
        from public.introductory_inquiries q
        left join public.sitter_profiles sp on sp.id = q.sitter_id
        left join public.profiles parent_profile on parent_profile.id = q.parent_id
        left join lateral (
          select m.created_at, left(m.content, 160) as preview
          from public.inquiry_messages m
          where m.inquiry_id = q.id
          order by m.created_at desc
          limit 1
        ) last_msg on true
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
  'Inquiries for the signed-in parent or sitter, with the latest inquiry message. No phone number.';

revoke all on function public.list_my_inquiries() from public;
revoke all on function public.list_my_inquiries() from anon;
revoke all on function public.list_my_inquiries() from service_role;
grant execute on function public.list_my_inquiries() to authenticated;

notify pgrst, 'reload schema';
