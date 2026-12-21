import "server-only";
import type { CatalogueProvider, MediaType, NormalizedItem, SearchResult } from "./types";

const API = "https://api.themoviedb.org/3";
const IMAGE = "https://image.tmdb.org/t/p/w342";
const SOURCE = "tmdb";

interface Named {
  name: string;
}
interface MovieSummary {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
}
interface TvSummary {
  id: number;
  name: string;
  first_air_date?: string;
  poster_path?: string | null;
}
interface MovieDetails extends MovieSummary {
  runtime?: number | null;
  genres?: Named[];
  credits?: { crew?: { job: string; name: string }[] };
}
interface TvDetails extends TvSummary {
  number_of_seasons?: number;
  last_air_date?: string;
  created_by?: Named[];
  networks?: Named[];
  genres?: Named[];
}

const year = (date?: string) => (date ? Number(date.slice(0, 4)) || undefined : undefined);
const cover = (path?: string | null) => (path ? `${IMAGE}${path}` : undefined);

async function get<T>(path: string, params: Record<string, string>, signal: AbortSignal): Promise<T> {
  const token = process.env.TMDB_ACCESS_TOKEN;
  if (!token) throw new Error("TMDB_ACCESS_TOKEN is not set");

  const url = new URL(API + path);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
    signal,
  });
  if (!res.ok) throw new Error(`TMDB ${res.status} for ${path}`);
  return (await res.json()) as T;
}

// TMDB movie and TV ids overlap, so external ids are stored as "movie:550" / "tv:1399".
export const tmdbProvider: CatalogueProvider = {
  source: SOURCE,
  types: ["movie", "tv"],

  async search(query: string, type: MediaType, signal: AbortSignal): Promise<SearchResult[]> {
    if (type === "movie") {
      const data = await get<{ results: MovieSummary[] }>(
        "/search/movie",
        { query, include_adult: "false" },
        signal,
      );
      return data.results.slice(0, 10).map(
        (r): SearchResult => ({
          type: "movie",
          title: r.title,
          year: year(r.release_date),
          coverUrl: cover(r.poster_path),
          source: SOURCE,
          externalId: `movie:${r.id}`,
        }),
      );
    }
    if (type === "tv") {
      const data = await get<{ results: TvSummary[] }>(
        "/search/tv",
        { query, include_adult: "false" },
        signal,
      );
      return data.results.slice(0, 10).map(
        (r): SearchResult => ({
          type: "tv",
          title: r.name,
          year: year(r.first_air_date),
          coverUrl: cover(r.poster_path),
          source: SOURCE,
          externalId: `tv:${r.id}`,
        }),
      );
    }
    return [];
  },

  async fetchDetails(externalId: string, type: MediaType, signal: AbortSignal): Promise<NormalizedItem> {
    const [kind, id] = externalId.split(":");
    if (kind !== type || !/^\d+$/.test(id ?? "")) throw new Error(`Bad TMDB id: ${externalId}`);

    if (type === "movie") {
      const m = await get<MovieDetails>(`/movie/${id}`, { append_to_response: "credits" }, signal);
      const directors = (m.credits?.crew ?? []).filter((c) => c.job === "Director").map((c) => c.name);
      return {
        type: "movie",
        title: m.title,
        year: year(m.release_date),
        creator: directors.join(", ") || undefined,
        coverUrl: cover(m.poster_path),
        source: SOURCE,
        externalId,
        details: {
          runtime_min: m.runtime ?? null,
          directors,
          genres: (m.genres ?? []).map((g) => g.name),
        },
      };
    }

    if (type === "tv") {
      const t = await get<TvDetails>(`/tv/${id}`, {}, signal);
      return {
        type: "tv",
        title: t.name,
        year: year(t.first_air_date),
        creator: (t.created_by ?? []).map((c) => c.name).join(", ") || undefined,
        coverUrl: cover(t.poster_path),
        source: SOURCE,
        externalId,
        details: {
          seasons: t.number_of_seasons ?? null,
          first_air_year: year(t.first_air_date) ?? null,
          last_air_year: year(t.last_air_date) ?? null,
          networks: (t.networks ?? []).map((n) => n.name),
          genres: (t.genres ?? []).map((g) => g.name),
        },
      };
    }

    throw new Error(`TMDB does not provide ${type}`);
  },
};
