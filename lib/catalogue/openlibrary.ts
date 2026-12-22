import "server-only";
import type { CatalogueProvider, MediaType, NormalizedItem, SearchResult } from "./types";

const SOURCE = "openlibrary";
const API = "https://openlibrary.org";
const COVERS = "https://covers.openlibrary.org/b/id";
const WORK_ID = /^OL\d+W$/;

interface SearchDoc {
  key: string; // "/works/OL45804W"
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  number_of_pages_median?: number;
  subject?: string[];
}
interface WorkRecord {
  title?: string;
  subjects?: string[];
  covers?: number[];
}

const cover = (id?: number) => (id && id > 0 ? `${COVERS}/${id}-M.jpg` : undefined);
const workId = (key: string) => key.replace("/works/", "");

async function get<T>(path: string, params: Record<string, string>, signal: AbortSignal): Promise<T> {
  // Open Library asks apps to identify themselves; this also raises the rate limit.
  const userAgent = process.env.OPEN_LIBRARY_USER_AGENT;
  if (!userAgent) throw new Error("OPEN_LIBRARY_USER_AGENT is not set");

  const url = new URL(API + path);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const res = await fetch(url, { headers: { "User-Agent": userAgent, accept: "application/json" }, signal });
  if (!res.ok) throw new Error(`Open Library ${res.status} for ${path}`);
  return (await res.json()) as T;
}

// The unit is the work (the book as a whole), not an edition. External ids look like "OL45804W".
export const openLibraryProvider: CatalogueProvider = {
  source: SOURCE,
  types: ["book"],

  async search(query: string, type: MediaType, signal: AbortSignal): Promise<SearchResult[]> {
    if (type !== "book") return [];

    const data = await get<{ docs: SearchDoc[] }>(
      "/search.json",
      { q: query, limit: "10", fields: "key,title,author_name,first_publish_year,cover_i" },
      signal,
    );

    return data.docs.flatMap((d): SearchResult[] => {
      const id = workId(d.key);
      if (!d.title || !WORK_ID.test(id)) return [];
      return [
        {
          type: "book",
          title: d.title,
          year: d.first_publish_year,
          creator: d.author_name?.slice(0, 3).join(", "),
          coverUrl: cover(d.cover_i),
          source: SOURCE,
          externalId: id,
        },
      ];
    });
  },

  async fetchDetails(externalId: string, type: MediaType, signal: AbortSignal): Promise<NormalizedItem> {
    if (type !== "book" || !WORK_ID.test(externalId)) throw new Error(`Bad Open Library id: ${externalId}`);

    // The search index has the richest record (authors, year, pages), so look the work up by key.
    const found = await get<{ docs: SearchDoc[] }>(
      "/search.json",
      {
        q: `key:"/works/${externalId}"`,
        limit: "1",
        fields: "key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject",
      },
      signal,
    );
    const doc = found.docs.find((d) => workId(d.key) === externalId);
    if (doc?.title) {
      return {
        type: "book",
        title: doc.title,
        year: doc.first_publish_year,
        creator: doc.author_name?.join(", "),
        coverUrl: cover(doc.cover_i),
        source: SOURCE,
        externalId,
        details: {
          authors: doc.author_name ?? [],
          pages: doc.number_of_pages_median ?? null,
          genres: (doc.subject ?? []).slice(0, 10),
        },
      };
    }

    // Fallback: the work record itself has a title, subjects and covers, but no author names or year.
    console.warn(`Open Library key search found nothing for ${externalId}; using the work record`);
    const work = await get<WorkRecord>(`/works/${externalId}.json`, {}, signal);
    if (!work.title) throw new Error(`Open Library work ${externalId} has no title`);
    return {
      type: "book",
      title: work.title,
      coverUrl: cover(work.covers?.[0]),
      source: SOURCE,
      externalId,
      details: { authors: [], pages: null, genres: (work.subjects ?? []).slice(0, 10) },
    };
  },
};
