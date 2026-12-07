-- "Seen by 4 of 6" under each announcement, for everyone on the team.
--
-- Reps can only read their own acknowledgments, so this hands out counts
-- (never names). "Of" is everyone active on the team except whoever posted it,
-- which is the same set of people it pops up for.

create or replace function public.announcement_seen_counts(p_ids uuid[])
returns table (
  announcement_id uuid,
  seen            integer,
  total           integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_active_user() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  return query
  select a.id,
         (select count(*)::integer
            from public.announcement_acks k
            join public.profiles p on p.id = k.user_id
           where k.announcement_id = a.id
             and p.active
             and p.id is distinct from a.author_id),
         (select count(*)::integer
            from public.profiles p
           where p.active
             and p.id is distinct from a.author_id)
  from public.announcements a
  where a.id = any (p_ids);
end;
$$;

revoke execute on function public.announcement_seen_counts(uuid[]) from anon, public;
grant execute on function public.announcement_seen_counts(uuid[]) to authenticated;
