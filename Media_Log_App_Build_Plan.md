# Media Log App: Build Plan

A Letterboxd/Goodreads-style site and app for logging and reviewing everything: books, movies, TV, albums, podcasts and (later) exhibitions. Users search to log items, follow friends to see their logs and reviews, and make lists that mix media types.

## Phase 0: Lock down decisions (about a week)

1. **Categories for v1.** Start with movies, TV, books, albums and podcasts. Each has a good free data source. Add exhibitions after the core works.
2. **Web first.** Build one responsive web app first, then wrap it as a mobile app later. Separate native iOS and Android builds at the start triple the work.
3. **What a log is (decided).** Rating out of 5 in half-star steps, review text, date consumed, rewatch/reread flag, tags, spoiler toggle.

## Phase 1: Foundations

1. **Stack (decided).** TypeScript end to end (Next.js for the site, React Native/Expo for the app later) with Postgres. No separate Python backend.
2. **Hosting and auth (decided).** Supabase for auth, Postgres and storage. Visibility rules enforced with Postgres row-level security. No custom login.
3. **Data model.** One generic `item` table with a `type` field and a JSON column for type-specific details, rather than a table per media type. This makes mixed-type lists easy. Core tables:
   - `profiles` (linked to the managed auth user)
   - `items` (type, title, year, creator, cover image, external source and ID)
   - `logs` (user, item, rating, review, date, status)
   - `follows` (follower, followed)
   - `lists` and `list_items` (ordered, optional note per entry)
4. **Git, CI and a staging environment** from day one.

## Phase 2: Search and the catalogue

The hardest part. Draft design: see `catalogue.ts` (provider adapters, unified search, cache on first log).

1. **A source per type:**
   - Movies and TV: TMDB
   - Books: Open Library or Google Books
   - Albums: MusicBrainz plus Cover Art Archive
   - Podcasts: Podcast Index or Apple’s iTunes Search API
   - Exhibitions: no good open source, so user-submitted
2. **Fetch on demand, then cache.** Query the external API when someone searches, and save a copy to your own `items` table the first time anyone logs a result. The catalogue grows only with what people use.
3. **User-created entries.** An “can’t find it? add it” form, with basic duplicate checks. Essential for exhibitions, useful as a fallback for everything else.
4. **Check each API’s terms** for attribution and commercial-use limits before building on them. Findings so far: TMDB is free for non-commercial use only and needs a paid commercial agreement before monetising; MusicBrainz is the same (free non-commercial, paid commercial plans); Open Library is meant for low-volume use, not high-traffic commercial backends; Podcast Index is free. Keep each source behind a provider adapter so one can be swapped.

## Phase 3: Core logging (first real milestone)

1. Sign up, log in, basic profile.
2. Unified search bar with filter by type.
3. Item page with details and a “Log this” button.
4. Log form (rating, review, date, spoiler toggle).
5. Diary/profile page listing everything you’ve logged.
6. Edit and delete a log.

Result: a working personal media diary. Use it yourself for a couple of weeks before moving on.

## Phase 4: Social

1. Follow and unfollow, with follower and following lists.
2. Activity feed of logs and reviews from people you follow. Start with a simple query ordered by date.
3. Likes and comments on reviews (optional for v1).
4. Public or private profile settings. Followers-only (with follow requests) comes later.
5. Find friends by username search first. Contact import can wait.

## Phase 5: Lists

1. Create a list with a title and description.
2. Add items of any type, reorder them, add a note per entry.
3. Public sharing links, ranked and unranked options.
4. Show lists on profiles, with likes and comments.
5. “Add to list” button on every item page.

## Phase 6: Polish and launch prep

1. Item pages that aggregate ratings and show reviews from everyone, friends first.
2. Stats page (e.g. “40 books and 90 films this year”).
3. “Want to” status (watchlist, reading list) for every media type.
4. Import tools, especially Goodreads CSV and Letterboxd export.
5. Moderation basics: report, block, terms of service and privacy policy.
6. Performance: image optimisation, search caching, database indexes.

## Phase 7: Mobile app

1. Wrap or rebuild with React Native/Expo, reusing the API and much of the logic.
2. Push notifications (new follower, comment on your review).
3. Submit to the app stores. Allow extra time for Apple review.

## Phase 8: Beta and iterate

1. Invite 20 to 50 friends and watch what they actually log versus what you expected.
2. Revisit: which categories get used, whether user-submitted exhibitions work, whether the feed is useful.
3. Only then consider recommendations, year-in-review pages or monetisation.

## Biggest risks

- **Catalogue quality.** Duplicates and bad metadata annoy people faster than missing features.
- **Empty feed problem.** A social app with no friends feels dead, so imports and easy friend-finding matter.
- **Scope creep.** Each media type has quirks (seasons, editions, tracks vs albums, podcast episodes vs shows). Decide early what the unit is for each, e.g. log the album, not individual tracks.

## Open decisions

Schema: `supabase/migrations/20261220000000_init_schema.sql` (RLS tests in `supabase/tests/database/`). Setup steps: `SETUP.md`.

Decided: duplicates in user-submitted items use a simple title/year check; missing reissues and translations is acceptable for now.

- Movie/TV data source once monetising (TMDB commercial licence vs alternative)
- Where to start: data model and search/catalogue design are the hardest to change later
