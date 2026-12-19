// Catalogue layer: draft design (v0.1). Server-side only (Next.js route handlers / server actions).
//
// Flow:
//   1. Search: fan out to the providers for the selected types, merge, and flag results
//      we already have cached in `items`.
//   2. Log: when a user logs a result we haven't cached, fetch full details from the
//      provider and upsert into `items` (service role). The catalogue only grows with use.
//   3. User-submitted items skip providers: insert directly with external_source = null.
//
// Provider notes (from the terms check):
//   TMDB         non-commercial only until we have a commercial agreement; attribution required;
//                cached content must be purged if the licence ends.
//   MusicBrainz  ~1 request/second per IP, meaningful User-Agent required; Cover Art Archive for covers.
//   Open Library 1 req/s (3 with a User-Agent and email); low-volume use; cache responses.
//   Podcast Index  free API key; short search cache recommended.

import type { SupabaseClient } from "@supabase/supabase-js";

export type MediaType = "movie" | "tv" | "book" | "album" | "podcast";

/** What a provider returns from search. Enough to render a result row. */
export interface SearchResult {
  type: MediaType;
  title: string;
  year?: number;
  creator?: string;
  coverUrl?: string;
  source: string;      // provider id, e.g. "tmdb"
  externalId: string;
}

/** What gets written to `items`. Same shape as the table, minus generated columns. */
export interface NormalizedItem extends SearchResult {
  details: Record<string, unknown>; // type-specific keys, see schema.sql
}

/** One adapter per external source. All provider-specific quirks live behind this. */
export interface CatalogueProvider {
  readonly source: string;
  readonly types: readonly MediaType[];
  search(query: string, type: MediaType, signal: AbortSignal): Promise<SearchResult[]>;
  fetchDetails(externalId: string, type: MediaType, signal: AbortSignal): Promise<NormalizedItem>;
}

/** Which provider serves which type. Swapping a source is a change here and nowhere else. */
export type ProviderRegistry = Record<MediaType, CatalogueProvider>;

export interface SearchHit extends SearchResult {
  itemId?: string; // set when already cached in `items`
}

const SEARCH_TIMEOUT_MS = 4000;

/**
 * Unified search. Types are queried in parallel; one slow or failing provider
 * doesn't block the rest.
 */
export async function unifiedSearch(
  db: SupabaseClient,
  providers: ProviderRegistry,
  query: string,
  types: MediaType[],
): Promise<{ hits: SearchHit[]; failed: MediaType[] }> {
  const settled = await Promise.allSettled(
    types.map((type) =>
      providers[type].search(query, type, AbortSignal.timeout(SEARCH_TIMEOUT_MS)),
    ),
  );

  const hits: SearchResult[] = [];
  const failed: MediaType[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") hits.push(...r.value);
    else failed.push(types[i]);
  });

  return { hits: await flagCached(db, hits), failed };
}

/** Attach our own item id to any result we've already cached. */
async function flagCached(db: SupabaseClient, hits: SearchResult[]): Promise<SearchHit[]> {
  if (hits.length === 0) return [];

  const sources = [...new Set(hits.map((h) => h.source))];
  const ids = hits.map((h) => h.externalId);
  const { data, error } = await db
    .from("items")
    .select("id, external_source, external_id")
    .in("external_source", sources)
    .in("external_id", ids);
  if (error) throw error;

  const cached = new Map(data.map((r) => [`${r.external_source}:${r.external_id}`, r.id as string]));
  return hits.map((h) => ({ ...h, itemId: cached.get(`${h.source}:${h.externalId}`) }));
}

/**
 * Return the item id for a search result, caching it first if needed.
 * Call this with the service-role client when a user logs, lists or wants a result.
 * Idempotent: two users logging the same new item at once end up with one row.
 */
export async function ensureItem(
  db: SupabaseClient,
  providers: ProviderRegistry,
  hit: SearchHit,
): Promise<string> {
  if (hit.itemId) return hit.itemId;

  const item = await providers[hit.type].fetchDetails(
    hit.externalId,
    hit.type,
    AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  );

  const { data, error } = await db
    .from("items")
    .upsert(
      {
        type: item.type,
        title: item.title,
        year: item.year ?? null,
        creator: item.creator ?? null,
        cover_url: item.coverUrl ?? null,
        external_source: item.source,
        external_id: item.externalId,
        details: item.details,
      },
      { onConflict: "external_source,external_id" },
    )
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

// Still to design:
//   - per-provider request queue (MusicBrainz 1 req/s) and a short search-result cache
//   - user-submitted items: duplicate check against items_title_trgm before insert
//   - cover images: hotlink vs copy to Supabase storage (check each provider's terms)
//   - attribution page covering every source
