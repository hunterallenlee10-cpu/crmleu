-- Team feed: filter to one person's activity.
--
-- team_feed() takes an optional p_user. Null (the default) is everyone, as
-- before; a profile id narrows the feed to that person. Filtering here rather
-- than in the app means a quiet rep's older entries still show, instead of
-- only whatever made the latest 100.

drop function public.team_feed(integer);

create function public.team_feed(p_limit integer default 500, p_user uuid default null)
returns table (
  id            bigint,
  created_at    timestamptz,
  user_id       uuid,
  actor_name    text,
  type          public.activity_type,
  to_stage      public.lead_stage,
  deal_value    numeric,
  lead_id       uuid,
  business_name text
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
         a.created_at,
         a.user_id,
         p.full_name,
         a.type,
         a.to_stage,
         case when a.to_stage = 'won' and l.stage = 'won' then l.deal_value end,
         l.id,
         l.business_name
  from public.activities a
  join public.profiles p on p.id = a.user_id
  join public.leads l on l.id = a.lead_id
  where a.type <> 'reassignment'
    and p.role = 'rep'
    and (p_user is null or a.user_id = p_user)
  order by a.created_at desc, a.id desc
  limit least(greatest(coalesce(p_limit, 500), 1), 1000);
end;
$$;

revoke execute on function public.team_feed(integer, uuid) from public, anon;
grant execute on function public.team_feed(integer, uuid) to authenticated, service_role;
