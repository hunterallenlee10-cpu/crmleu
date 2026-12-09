-- Dashboard: all-time revenue. Same as dashboard_won_this_month in
-- 20261011000000_admin.sql, but counts every deal that is Won today, whatever
-- its won date.

create function public.dashboard_won_all_time()
returns table (owner_id uuid, deals bigint, revenue numeric)
language sql
stable
set search_path = ''
as $$
  select owner_id, count(*), coalesce(sum(deal_value), 0)
  from public.leads
  where stage = 'won'
  group by owner_id
$$;

revoke execute on function public.dashboard_won_all_time() from public, anon;
grant execute on function public.dashboard_won_all_time() to authenticated, service_role;
