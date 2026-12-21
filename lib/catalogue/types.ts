import type { Json } from "@/lib/database.types";

export type MediaType = "movie" | "tv" | "book" | "album" | "podcast";

/** What a provider returns from search. Enough to render a result row. */
export interface SearchResult {
  type: MediaType;
  title: string;
  year?: number;
  creator?: string;
  coverUrl?: string;
  source: string; // provider id, e.g. "tmdb"
  externalId: string; // unique within the source, including the type where ids overlap
}

/** What gets written to `items`. */
export interface NormalizedItem extends SearchResult {
  details: { [key: string]: Json | undefined };
}

/** One adapter per external source. Provider-specific quirks stay behind this. */
export interface CatalogueProvider {
  readonly source: string;
  readonly types: readonly MediaType[];
  search(query: string, type: MediaType, signal: AbortSignal): Promise<SearchResult[]>;
  fetchDetails(externalId: string, type: MediaType, signal: AbortSignal): Promise<NormalizedItem>;
}
