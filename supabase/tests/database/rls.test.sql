-- RLS tests. Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Fixtures (inserted as the superuser, so RLS is bypassed)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@test.local');

insert into profiles (id, username, visibility) values
  ('00000000-0000-0000-0000-00000000000a', 'alice', 'public'),
  ('00000000-0000-0000-0000-00000000000b', 'bob', 'private');

insert into items (id, type, title, year) values
  ('00000000-0000-0000-0000-000000000001', 'movie', 'Test Film', 2000);

insert into logs (user_id, item_id, status, rating) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', 'done', 8),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000001', 'done', 6);

insert into lists (id, user_id, title, visibility) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Alice list', 'public'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'Bob list', 'public');

-- Signed out
set local role anon;
select is((select count(*) from logs)::int, 1, 'anon sees only the public profile''s logs');
select is((select count(*) from lists)::int, 1, 'anon sees only lists from public profiles');

-- Signed in as Alice (public profile)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select is((select count(*) from logs)::int, 1, 'alice cannot see bob''s private logs');
select throws_ok(
  $$insert into logs (user_id, item_id, status) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000001', 'done')$$,
  '42501', null, 'alice cannot log as bob');
select throws_ok(
  $$insert into items (type, title, external_source, external_id) values ('movie', 'Fake', 'tmdb', '1')$$,
  '42501', null, 'users cannot insert externally sourced items');
select lives_ok(
  $$insert into items (type, title, created_by) values ('movie', 'My Film', '00000000-0000-0000-0000-00000000000a')$$,
  'alice can add a user-submitted item');

-- Signed in as Bob (private profile)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select is((select count(*) from logs)::int, 2, 'bob sees his own logs and the public ones');
select is((select count(*) from lists)::int, 2, 'bob sees his own list and the public profile''s list');

select * from finish();
rollback;
