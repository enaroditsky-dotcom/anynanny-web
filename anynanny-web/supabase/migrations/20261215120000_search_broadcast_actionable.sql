-- Sitter-only list of Search Broadcast requests that still need a reply.
--
-- Sitters cannot select search_broadcasts or search_broadcast_recipients.
-- Those policies stay parent-only. This function returns display fields for
-- the signed-in sitter's own open, unanswered recipient rows.
-- It does not insert notifications, send push, or grant phone access.
--
-- Not applied to Production by this change.

create index if not exists search_broadcast_recipients_sitter_broadcast_idx
  on public.search_broadcast_recipients (sitter_id, broadcast_id);

create or replace function public.list_my_actionable_search_broadcasts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_sitter uuid := auth.uid();
begin
  if v_sitter is null then
    return '[]'::jsonb;
  end if;

  if not exists (
    select 1
    from public.profiles profile
    where profile.id = v_sitter
      and profile.role = 'sitter'
  ) then
    return '[]'::jsonb;
  end if;

  if public.is_account_suspended(v_sitter) then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(to_jsonb(item) order by item.created_at desc)
    from (
      select
        broadcast.id as broadcast_id,
        notice.id as notification_id,
        nullif(btrim(coalesce(broadcast.criteria->>'search_city', '')), '') as city,
        case
          when coalesce(broadcast.criteria->>'start_time', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
            then to_char(
              ((broadcast.criteria->>'start_time')::timestamptz at time zone 'Asia/Jerusalem'),
              'YYYY-MM-DD'
            )
        end as booking_date,
        case
          when coalesce(broadcast.criteria->>'start_time', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
            then to_char(
              ((broadcast.criteria->>'start_time')::timestamptz at time zone 'Asia/Jerusalem'),
              'HH24:MI'
            )
        end as start_time,
        case
          when coalesce(broadcast.criteria->>'end_time', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
            then to_char(
              ((broadcast.criteria->>'end_time')::timestamptz at time zone 'Asia/Jerusalem'),
              'HH24:MI'
            )
        end as end_time,
        coalesce(notice.created_at, broadcast.created_at) as created_at
      from public.search_broadcast_recipients recipient
      join public.search_broadcasts broadcast
        on broadcast.id = recipient.broadcast_id
       and broadcast.parent_id = recipient.parent_id
      left join public.notifications notice
        on notice.user_id = v_sitter
       and notice.kind = 'search_broadcast'
       and notice.dedupe_key = broadcast.id::text
      where recipient.sitter_id = v_sitter
        and broadcast.expires_at > pg_catalog.now()
        and not exists (
          select 1
          from public.search_broadcast_responses response
          where response.broadcast_id = broadcast.id
            and response.sitter_id = v_sitter
        )
        and not public.is_account_suspended(broadcast.parent_id)
        and not public.is_blocked_pair(broadcast.parent_id, v_sitter)
        and public.sitter_accepts_parent_request(v_sitter, broadcast.parent_id)
    ) item
  ), '[]'::jsonb);
end;
$$;

comment on function public.list_my_actionable_search_broadcasts() is
  'Open Search Broadcast requests for the signed-in sitter. A read notification still qualifies until the sitter replies or the broadcast closes. Omits expired, cancelled, answered, blocked, and suspended requests. Does not notify or reveal a phone.';

revoke all on function public.list_my_actionable_search_broadcasts() from public, anon, authenticated, service_role;
grant execute on function public.list_my_actionable_search_broadcasts() to authenticated;

notify pgrst, 'reload schema';
