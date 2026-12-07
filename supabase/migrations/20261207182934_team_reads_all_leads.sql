-- Everyone on the team can see every lead and its history (calls, notes,
-- stage changes), read-only.
--
--   * Reading: any active team member can read any lead and any lead's
--     activities. Deactivated people still see nothing.
--   * Writing is unchanged: only a lead's owner (or an admin) can edit it, log
--     activity on it, or add notes to it, and only admins delete or reassign.
--     Those are separate policies and triggers, untouched here.
--   * The team feed now shows which lead each entry was on, for everyone.

drop policy "leads: read own or admin" on public.leads;

create policy "leads: active members read all"
  on public.leads for select to authenticated
  using ((select public.is_active_user()));

drop policy "activities: read on visible leads" on public.activities;

create policy "activities: active members read all"
  on public.activities for select to authenticated
  using ((select public.is_active_user()));

create or replace function public.team_feed(p_limit integer default 500)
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
  order by a.created_at desc, a.id desc
  limit least(greatest(coalesce(p_limit, 500), 1), 1000);
end;
$$;
