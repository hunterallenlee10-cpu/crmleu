-- Announcements pop up until each person acknowledges them.
--
--   * announcement_acks records who has acknowledged which announcement, and when.
--     Everyone writes only their own; admins can read everyone's.
--   * my_unread_announcements() is what pops up: announcements I haven't
--     acknowledged and didn't post myself, oldest first.

create table public.announcement_acks (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  acknowledged_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

create index announcement_acks_user_idx on public.announcement_acks (user_id);

alter table public.announcement_acks enable row level security;

create policy "announcement_acks: read own, admins read all"
  on public.announcement_acks for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "announcement_acks: active members ack for themselves"
  on public.announcement_acks for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_active_user()));

-- No update or delete policies: an acknowledgment stands once it's made.

revoke all on public.announcement_acks from anon;

create or replace function public.my_unread_announcements(p_limit integer default 20)
returns table (
  id         uuid,
  body       text,
  author_id  uuid,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select u.id, u.body, u.author_id, u.created_at
  from (
    select a.id, a.body, a.author_id, a.created_at
    from public.announcements a
    where a.author_id is distinct from auth.uid()
      and not exists (
        select 1 from public.announcement_acks k
        where k.announcement_id = a.id and k.user_id = auth.uid()
      )
    order by a.created_at desc, a.id desc
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
  ) u
  order by u.created_at, u.id;
$$;

revoke execute on function public.my_unread_announcements(integer) from anon, public;
grant execute on function public.my_unread_announcements(integer) to authenticated;
