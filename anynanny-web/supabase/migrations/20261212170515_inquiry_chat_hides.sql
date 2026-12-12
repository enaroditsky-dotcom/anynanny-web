-- Per-user soft hide for an introductory-inquiry conversation.
-- Messages, the inquiry row, and the other participant's inbox stay intact.
-- A message newer than hidden_at shows the conversation again.
--
-- public.introductory_inquiries is not granted to authenticated, so a policy
-- that selects that table directly would fail. inquiry_message_row_visible
-- is the existing security-definer participant check and returns only a boolean.

create table if not exists public.inquiry_chat_hides (
  user_id uuid not null references auth.users (id) on delete cascade,
  inquiry_id uuid not null references public.introductory_inquiries (id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, inquiry_id)
);

comment on table public.inquiry_chat_hides is
  'Hides one introductory-inquiry conversation from one participant inbox. Does not delete messages. Newer message activity reveals it again.';

comment on column public.inquiry_chat_hides.hidden_at is
  'When this user hid the conversation. A message newer than this timestamp makes the conversation visible again.';

create index if not exists inquiry_chat_hides_inquiry_id_idx
  on public.inquiry_chat_hides (inquiry_id);

alter table public.inquiry_chat_hides enable row level security;

revoke all on table public.inquiry_chat_hides from public;
revoke all on table public.inquiry_chat_hides from anon;
revoke all on table public.inquiry_chat_hides from authenticated;
grant select, insert, update on table public.inquiry_chat_hides to authenticated;

drop policy if exists inquiry_chat_hides_select_own on public.inquiry_chat_hides;
create policy inquiry_chat_hides_select_own
  on public.inquiry_chat_hides
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists inquiry_chat_hides_insert_own on public.inquiry_chat_hides;
create policy inquiry_chat_hides_insert_own
  on public.inquiry_chat_hides
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.inquiry_message_row_visible(inquiry_id)
  );

drop policy if exists inquiry_chat_hides_update_own on public.inquiry_chat_hides;
create policy inquiry_chat_hides_update_own
  on public.inquiry_chat_hides
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.inquiry_message_row_visible(inquiry_id)
  );

notify pgrst, 'reload schema';
