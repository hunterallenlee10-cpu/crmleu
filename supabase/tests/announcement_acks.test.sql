-- Announcement pop-ups: each person acknowledges for themselves; what's left pops up.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local', '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'rep.a@test.local', '{"full_name":"Rep A"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'rep.b@test.local', '{"full_name":"Rep B"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'gone@test.local',  '{"full_name":"Gone Rep"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set active = false where id = '00000000-0000-0000-0000-0000000000d1';

insert into public.announcements (id, body, author_id, created_at) values
  ('66666666-0000-0000-0000-000000000001', 'First',  '00000000-0000-0000-0000-00000000000a', now() - interval '2 days'),
  ('66666666-0000-0000-0000-000000000002', 'Second', '00000000-0000-0000-0000-00000000000a', now() - interval '1 day');

create function pg_temp.login_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
grant all on all tables in schema pg_temp to public;
grant all on all sequences in schema pg_temp to public;

-------------------------------------------------------------------------------
select pg_temp.login_as('00000000-0000-0000-0000-0000000000a1');

select results_eq(
  $$select body from public.my_unread_announcements()$$,
  $$values ('First'), ('Second')$$,
  'a rep sees every announcement they have not acknowledged, oldest first'
);
select lives_ok(
  $$insert into public.announcement_acks (announcement_id) values ('66666666-0000-0000-0000-000000000001')$$,
  'a rep can acknowledge an announcement'
);
select is(
  (select user_id from public.announcement_acks where announcement_id = '66666666-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000a1'::uuid,
  'the acknowledgment defaults to whoever made it'
);
select results_eq(
  $$select body from public.my_unread_announcements()$$,
  $$values ('Second')$$,
  'an acknowledged announcement stops popping up'
);
select lives_ok(
  $$insert into public.announcement_acks (announcement_id) values ('66666666-0000-0000-0000-000000000001')
    on conflict do nothing$$,
  'acknowledging twice is harmless'
);
select throws_ok(
  $$insert into public.announcement_acks (announcement_id, user_id)
    values ('66666666-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null,
  'a rep cannot acknowledge for someone else'
);
select is_empty(
  $$delete from public.announcement_acks returning 1$$,
  'a rep cannot take an acknowledgment back'
);

-------------------------------------------------------------------------------
select pg_temp.login_as('00000000-0000-0000-0000-0000000000b1');

select results_eq(
  $$select body from public.my_unread_announcements()$$,
  $$values ('First'), ('Second')$$,
  'one person acknowledging does not clear it for anyone else'
);
select is_empty(
  $$select 1 from public.announcement_acks$$,
  'reps cannot see other people''s acknowledgments'
);

-------------------------------------------------------------------------------
select pg_temp.login_as('00000000-0000-0000-0000-00000000000a');

select is_empty(
  $$select 1 from public.my_unread_announcements()$$,
  'nothing pops up for the admin who posted it'
);
select results_eq(
  $$select user_id from public.announcement_acks$$,
  $$values ('00000000-0000-0000-0000-0000000000a1'::uuid)$$,
  'admins can see who has acknowledged'
);

-------------------------------------------------------------------------------
-- Seen counts: Rep A has acknowledged "First". Of = Rep A + Rep B (the author
-- and the deactivated rep don't count).
select pg_temp.login_as('00000000-0000-0000-0000-0000000000b1');

select results_eq(
  $$select announcement_id, seen, total from public.announcement_seen_counts(
      array['66666666-0000-0000-0000-000000000001', '66666666-0000-0000-0000-000000000002']::uuid[])
    order by announcement_id$$,
  $$values ('66666666-0000-0000-0000-000000000001'::uuid, 1, 2),
           ('66666666-0000-0000-0000-000000000002'::uuid, 0, 2)$$,
  'any rep can see how many people have seen each announcement'
);

reset role;
insert into public.announcement_acks (announcement_id, user_id) values
  ('66666666-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1');
select pg_temp.login_as('00000000-0000-0000-0000-0000000000b1');
select is(
  (select seen from public.announcement_seen_counts(array['66666666-0000-0000-0000-000000000001']::uuid[])),
  1,
  'deactivated people are left out of the seen count'
);

reset role;
update public.profiles set active = true where id = '00000000-0000-0000-0000-0000000000d1';
select pg_temp.login_as('00000000-0000-0000-0000-0000000000b1');
select results_eq(
  $$select seen, total from public.announcement_seen_counts(array['66666666-0000-0000-0000-000000000001']::uuid[])$$,
  $$values (2, 3)$$,
  'reactivating someone puts them back in both counts'
);
reset role;
update public.profiles set active = false where id = '00000000-0000-0000-0000-0000000000d1';

-------------------------------------------------------------------------------
select pg_temp.login_as('00000000-0000-0000-0000-0000000000d1');
select throws_ok(
  $$select * from public.announcement_seen_counts(array['66666666-0000-0000-0000-000000000001']::uuid[])$$,
  '42501', null,
  'deactivated users cannot read seen counts'
);
select throws_ok(
  $$insert into public.announcement_acks (announcement_id) values ('66666666-0000-0000-0000-000000000002')$$,
  '42501', null,
  'deactivated users cannot acknowledge'
);

select * from finish();
rollback;
