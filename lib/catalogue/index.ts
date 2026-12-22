import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { openLibraryProvider } from "./openlibrary";
import { tmdbProvider } from "./tmdb";
import type { CatalogueProvider, MediaType, SearchResult } from "./types";

/** Which provider serves which type. Swapping or adding a source is a change here only. */
const providers: Partial<Record<MediaType, CatalogueProvider>> = {
  movie: tmdbProvider,
  tv: tmdbProvider,
  book: openLibraryProvider,
};

export const searchableTypes = Object.keys(providers) as MediaType[];

export function isSearchableType(value: string): value is MediaType {
  return (searchableTypes as string[]).includes(value);
}

const SEARCH_TIMEOUT_MS = 4000;
const DETAILS_TIMEOUT_MS = 8000;

/** Searches the given types in parallel. One failing provider doesn't block the rest. */
export async function unifiedSearch(query: string, types: MediaType[]) {
  const settled = await Promise.allSettled(
    types.map((type) => {
      const provider = providers[type];
      if (!provider) return Promise.resolve<SearchResult[]>([]);
      return provider.search(query, type, AbortSignal.timeout(SEARCH_TIMEOUT_MS));
    }),
  );

  const hits: SearchResult[] = [];
  const failed: MediaType[] = [];
  settled.forEach((result, i) => {
    if (result.status === "fulfilled") {
      hits.push(...result.value);
    } else {
      console.error(`Search failed for ${types[i]}:`, result.reason);
      failed.push(types[i]);
    }
  });
  return { hits, failed };
}

/**
 * Returns our item id for an external record, caching it in `items` first if needed.
 * Only ids come from the client; the details are always fetched from the provider here.
 */
export async function ensureItem(type: MediaType, source: string, externalId: string): Promise<string> {
  const provider = providers[type];
  if (!provider || provider.source !== source) throw new Error(`Unknown source ${source} for ${type}`);

  const db = createAdminClient();
  const find = () =>
    db.from("items").select("id").eq("external_source", source).eq("external_id", externalId).maybeSingle();

  const { data: existing } = await find();
  if (existing) return existing.id;

  const item = await provider.fetchDetails(externalId, type, AbortSignal.timeout(DETAILS_TIMEOUT_MS));
  const { data, error } = await db
    .from("items")
    .insert({
      type: item.type,
      title: item.title,
      year: item.year ?? null,
      creator: item.creator ?? null,
      cover_url: item.coverUrl ?? null,
      external_source: item.source,
      external_id: item.externalId,
      details: item.details,
    })
    .select("id")
    .single();

  if (error) {
    // Someone cached the same item between our check and our insert (unique violation).
    if (error.code === "23505") {
      const { data: raced } = await find();
      if (raced) return raced.id;
    }
    throw error;
  }
  return data.id;
}
