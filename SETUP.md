# Phase 1 setup

Commands are from memory of the current tooling. If one fails, check the current Supabase and Next.js docs, as flags and key names change.

## Prerequisites
Node 24 (current LTS; 22 also works), Docker (for local Supabase), and accounts on GitHub, Supabase and Vercel.

## 1. Repo and app
```bash
npx create-next-app@latest dex --ts --eslint --app
cd dex
git init && git add -A && git commit -m "Initial Next.js app"
npm i @supabase/supabase-js @supabase/ssr
```
Create the GitHub repo and push. Copy into the repo: `supabase/` (migration and test), `.github/workflows/ci.yml`, `catalogue.ts` (into `src/lib/` or similar) and the build plan.

## 2. Local database
```bash
npx supabase init          # skip if supabase/config.toml already exists
npx supabase start         # needs Docker
npx supabase db reset      # applies supabase/migrations
npx supabase test db       # runs supabase/tests/database/rls.test.sql
```
Fix any failing RLS test before going further. Expect to adjust the tests as much as the policies.

## 3. Hosted projects (staging and production)
Create two Supabase projects, `dex-staging` and `dex-prod`.
```bash
npx supabase link --project-ref <staging-ref>
npx supabase db push
```
Repeat for production only after staging works. Schema changes after this go through new files: `npx supabase migration new <name>`. Never edit the applied migration.

## 4. Environment variables
In `.env.local` (git-ignored), from the Supabase dashboard:
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=      # the public/anon (publishable) key
SUPABASE_SERVICE_ROLE_KEY=          # secret key, server only, never NEXT_PUBLIC_
TMDB_API_KEY=
PODCAST_INDEX_KEY=
PODCAST_INDEX_SECRET=
MUSICBRAINZ_USER_AGENT="Dex/0.1 (you@example.com)"
OPEN_LIBRARY_USER_AGENT="Dex/0.1 (you@example.com)"
```
Generate database types: `npx supabase gen types typescript --local > src/lib/database.types.ts`

## 5. Hosting
Connect the GitHub repo to Vercel. Set production variables to the production project and preview variables to staging, so pull request previews never touch production data.

## 6. Auth
Enable email sign-in in the Supabase dashboard for both projects. Profiles are created in an onboarding step after first sign-in (the user picks a username), not by a database trigger, because the username must be unique and chosen by the user. Until a profile exists the user can't log anything.

## Done when
- `supabase test db` passes locally and in CI
- Staging has the schema applied and a test user can sign up and create a profile
- A Vercel preview deploys against staging
- The service-role key appears only in server code and Vercel's server-side variables
