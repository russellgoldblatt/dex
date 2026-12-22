import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSearchableType, searchableTypes, unifiedSearch } from "@/lib/catalogue";
import { openResult } from "./actions";

const wrap = { maxWidth: 640, margin: "3rem auto", padding: "0 1rem" } as const;
const TYPE_LABEL: Record<string, string> = { movie: "Movie", tv: "TV show", book: "Book" };

type SearchParams = Promise<{ q?: string; type?: string; error?: string }>;

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <main style={wrap}>
          <p>Loading…</p>
        </main>
      }
    >
      <Search searchParams={searchParams} />
    </Suspense>
  );
}

async function Search({ searchParams }: { searchParams: SearchParams }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { q = "", type = "all", error } = await searchParams;
  const query = q.trim();
  const types = isSearchableType(type) ? [type] : searchableTypes;
  const { hits, failed } = query ? await unifiedSearch(query, types) : { hits: [], failed: [] };

  return (
    <main style={wrap}>
      <p>
        <Link href="/">Dex</Link>
      </p>
      <h1>Search</h1>

      <form action="/search" style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
        <input name="q" defaultValue={query} placeholder="Search…" required style={{ flex: 1 }} />
        <select name="type" defaultValue={isSearchableType(type) ? type : "all"}>
          <option value="all">All</option>
          <option value="movie">Movies</option>
          <option value="tv">TV</option>
          <option value="book">Books</option>
        </select>
        <button>Search</button>
      </form>

      {error && <p role="alert">{error}</p>}
      {failed.length > 0 && <p role="alert">Couldn&apos;t load results for: {failed.join(", ")}.</p>}
      {query && hits.length === 0 && failed.length === 0 && <p>No results.</p>}

      <ul style={{ listStyle: "none", padding: 0 }}>
        {hits.map((hit) => (
          <li
            key={`${hit.source}:${hit.externalId}`}
            style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem" }}
          >
            {hit.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hit.coverUrl} alt="" width={46} height={69} />
            ) : (
              <div style={{ width: 46, height: 69, background: "#ddd" }} />
            )}
            <form action={openResult}>
              <input type="hidden" name="type" value={hit.type} />
              <input type="hidden" name="source" value={hit.source} />
              <input type="hidden" name="externalId" value={hit.externalId} />
              <button type="submit">
                {hit.title}
                {hit.year ? ` (${hit.year})` : ""}
              </button>
              <div>{TYPE_LABEL[hit.type] ?? hit.type}</div>
              {hit.creator && <div>{hit.creator}</div>}
            </form>
          </li>
        ))}
      </ul>

      <p style={{ fontSize: "0.8rem" }}>
        This product uses the TMDB API but is not endorsed or certified by TMDB. Book data from Open Library.
      </p>
    </main>
  );
}
