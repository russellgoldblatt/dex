-- Media Log App: draft schema (Postgres, Supabase-style auth)
-- Draft v0.1. Nothing here is final until the open decisions are closed.

create extension if not exists pg_trgm;
create extension if not exists citext;

create type media_type as enum ('movie', 'tv', 'book', 'album', 'podcast', 'exhibition');
create type log_status as enum ('done', 'in_progress', 'want');   -- want = watchlist / reading list
create type visibility as enum ('public', 'private');  -- 'followers' (with follow requests) comes later

-- ---------------------------------------------------------------
-- Users. Auth lives in the managed service; this is the public profile.
-- ---------------------------------------------------------------
create table profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      citext not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name  text,
  bio           text,
  avatar_url    text,
  visibility    visibility not null default 'public',
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Items. One row per "unit" of media. The unit is:
--   movie      -> the film
--   tv         -> the show (not season or episode)
--   book       -> the work (not the edition)
--   album      -> the album/EP/single release group (not tracks)
--   podcast    -> the show (not episodes)
--   exhibition -> the exhibition
-- Rows are created lazily: first time anyone logs a search result.
--
-- details (jsonb) by type, all optional:
--   movie:      { runtime_min, directors[], genres[] }
--   tv:         { seasons, first_air_year, last_air_year, networks[], genres[] }
--   book:       { authors[], pages, isbn13, series, genres[] }
--   album:      { artists[], label, track_count, release_type }
--   podcast:    { hosts[], feed_url, episode_count }
--   exhibition: { venue, city, country, start_date, end_date }
-- ---------------------------------------------------------------
create table items (
  id               uuid primary key default gen_random_uuid(),
  type             media_type not null,
  title            text not null,
  year             smallint,
  creator          text,                  -- display string: director, author, artist, host, venue
  cover_url        text,
  external_source  text,                  -- 'tmdb', 'openlibrary', 'musicbrainz', 'podcastindex', or null
  external_id      text,
  details          jsonb not null default '{}'::jsonb,
  created_by       uuid references profiles (id) on delete set null,  -- set for user-submitted items
  merged_into      uuid references items (id),                        -- duplicate resolution, see below
  created_at       timestamptz not null default now(),
  check ((external_source is null) = (external_id is null))
);

-- One cached row per external record.
create unique index items_external_uniq
  on items (external_source, external_id)
  where external_source is not null;

-- Local search over cached items, and duplicate checks on user-submitted ones.
create index items_title_trgm on items using gin (title gin_trgm_ops);
create index items_type_year  on items (type, year);

-- Duplicates: user-submitted items are checked against this trigram index on submit
-- (same type, similar title, year within 1). If one is found, we ask the user to
-- confirm. If a duplicate gets through anyway, set merged_into on the loser and
-- repoint its logs and list_items in a single transaction.

-- ---------------------------------------------------------------
-- Logs. One row per entry. A rewatch is a new row, so the diary keeps history.
-- ---------------------------------------------------------------
create table logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles (id) on delete cascade,
  item_id      uuid not null references items (id),
  status       log_status not null default 'done',
  rating       smallint check (rating between 1 and 10),   -- half stars: 1 = 0.5, 10 = 5.0
  review       text,
  contains_spoilers boolean not null default false,
  consumed_on  date,                                       -- when they watched/read/listened
  is_repeat    boolean not null default false,             -- rewatch / reread / relisten
  tags         text[] not null default '{}',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (status = 'done' or (rating is null and review is null))  -- only finished items get rated
);

create index logs_user_diary  on logs (user_id, consumed_on desc nulls last, created_at desc);
create index logs_user_feed   on logs (user_id, created_at desc) where status = 'done';
create index logs_item        on logs (item_id) where status = 'done';

-- One "want" entry per user per item.
create unique index logs_want_uniq on logs (user_id, item_id) where status = 'want';

-- ---------------------------------------------------------------
-- Follows
-- ---------------------------------------------------------------
create table follows (
  follower_id  uuid not null references profiles (id) on delete cascade,
  followed_id  uuid not null references profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index follows_followed on follows (followed_id);

-- Feed = logs where user_id in (select followed_id from follows where follower_id = :me),
-- ordered by created_at desc. Fine at this scale; no fan-out table needed yet.

-- ---------------------------------------------------------------
-- Lists. Can mix media types.
-- ---------------------------------------------------------------
create table lists (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles (id) on delete cascade,
  title        text not null,
  description  text,
  is_ranked    boolean not null default false,
  visibility   visibility not null default 'public',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index lists_user on lists (user_id, updated_at desc);

create table list_items (
  list_id    uuid not null references lists (id) on delete cascade,
  item_id    uuid not null references items (id),
  position   integer not null,
  note       text,
  added_at   timestamptz not null default now(),
  primary key (list_id, item_id)
);

create index list_items_order on list_items (list_id, position);
create index list_items_item  on list_items (item_id);

-- ---------------------------------------------------------------
-- Deliberately left out of v1: likes, comments, blocks/reports, notifications,
-- followers-only visibility and follow requests. Add them in Phases 4 and 6.
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- Row-level security
-- Rules: profiles are readable by everyone (needed for search and follow lists).
-- Logs and lists are readable by their owner, or by anyone if the owner's profile
-- is public (lists must also be public). Users only write their own rows.
-- Items are written by the server (service role bypasses RLS) when caching external
-- results; signed-in users can only add user-submitted items.
-- (select auth.uid()) is wrapped so Postgres evaluates it once per query.
-- ---------------------------------------------------------------
alter table profiles   enable row level security;
alter table items      enable row level security;
alter table logs       enable row level security;
alter table follows    enable row level security;
alter table lists      enable row level security;
alter table list_items enable row level security;

-- profiles
create policy profiles_read   on profiles for select using (true);
create policy profiles_insert on profiles for insert with check (id = (select auth.uid()));
create policy profiles_update on profiles for update using (id = (select auth.uid()));

-- items: readable by all; users may add user-submitted items only; no user edits or deletes
create policy items_read   on items for select using (true);
create policy items_insert on items for insert
  with check (external_source is null and created_by = (select auth.uid()));

-- logs
create policy logs_read on logs for select using (
  user_id = (select auth.uid())
  or exists (select 1 from profiles p where p.id = logs.user_id and p.visibility = 'public')
);
create policy logs_insert on logs for insert with check (user_id = (select auth.uid()));
create policy logs_update on logs for update using (user_id = (select auth.uid()));
create policy logs_delete on logs for delete using (user_id = (select auth.uid()));

-- follows: the follow graph is public
create policy follows_read   on follows for select using (true);
create policy follows_insert on follows for insert with check (follower_id = (select auth.uid()));
create policy follows_delete on follows for delete using (follower_id = (select auth.uid()));

-- lists
create policy lists_read on lists for select using (
  user_id = (select auth.uid())
  or (visibility = 'public'
      and exists (select 1 from profiles p where p.id = lists.user_id and p.visibility = 'public'))
);
create policy lists_insert on lists for insert with check (user_id = (select auth.uid()));
create policy lists_update on lists for update using (user_id = (select auth.uid()));
create policy lists_delete on lists for delete using (user_id = (select auth.uid()));

-- list_items: follow the parent list for reads; only the list owner writes
create policy list_items_read on list_items for select
  using (exists (select 1 from lists l where l.id = list_items.list_id));
create policy list_items_write on list_items for all
  using (exists (select 1 from lists l where l.id = list_items.list_id and l.user_id = (select auth.uid())))
  with check (exists (select 1 from lists l where l.id = list_items.list_id and l.user_id = (select auth.uid())));
