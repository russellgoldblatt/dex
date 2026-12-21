import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createLog } from "./actions";

const wrap = { maxWidth: 560, margin: "3rem auto", padding: "0 1rem" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPE_LABEL: Record<string, string> = {
  movie: "Movie",
  tv: "TV show",
  book: "Book",
  album: "Album",
  podcast: "Podcast",
  exhibition: "Exhibition",
};
const RATINGS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string }>;

export default function ItemPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <main style={wrap}>
          <p>Loading…</p>
        </main>
      }
    >
      <Item params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Item({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: item } = await supabase
    .from("items")
    .select("id, type, title, year, creator, cover_url, external_source")
    .eq("id", id)
    .maybeSingle();
  if (!item) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: myLogs } = user
    ? await supabase
        .from("logs")
        .select("id, rating, consumed_on, created_at")
        .eq("item_id", id)
        .eq("user_id", user.id)
        .eq("status", "done")
        .order("created_at", { ascending: false })
    : { data: null };

  return (
    <main style={wrap}>
      <p>
        <Link href="/search">← Search</Link>
      </p>

      <div style={{ display: "flex", gap: "1rem" }}>
        {item.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.cover_url} alt="" width={120} />
        )}
        <div>
          <h1 style={{ marginTop: 0 }}>
            {item.title}
            {item.year ? ` (${item.year})` : ""}
          </h1>
          <p>{TYPE_LABEL[item.type] ?? item.type}</p>
          {item.creator && <p>{item.creator}</p>}
        </div>
      </div>

      {myLogs && myLogs.length > 0 && (
        <p>
          You&apos;ve logged this {myLogs.length} {myLogs.length === 1 ? "time" : "times"}.
        </p>
      )}

      <h2>Log this</h2>
      {error && <p role="alert">{error}</p>}

      {user ? (
        <form action={createLog} style={{ display: "grid", gap: "0.75rem" }}>
          <input type="hidden" name="itemId" value={item.id} />

          <label>
            Rating
            <select name="rating" defaultValue="" style={{ display: "block" }}>
              <option value="">No rating</option>
              {RATINGS.map((n) => (
                <option key={n} value={n}>
                  {n / 2} / 5
                </option>
              ))}
            </select>
          </label>

          <label>
            Date (optional)
            <input type="date" name="consumedOn" style={{ display: "block" }} />
          </label>

          <label>
            Review (optional)
            <textarea name="review" rows={5} maxLength={5000} style={{ display: "block", width: "100%" }} />
          </label>

          <label>
            <input type="checkbox" name="spoilers" /> Contains spoilers
          </label>
          <label>
            <input type="checkbox" name="repeat" /> Rewatch / reread / relisten
          </label>

          <label>
            Tags (comma separated)
            <input name="tags" style={{ display: "block", width: "100%" }} />
          </label>

          <button>Save log</button>
        </form>
      ) : (
        <p>
          <Link href="/login">Log in</Link> to log this.
        </p>
      )}

      {item.external_source === "tmdb" && (
        <p style={{ fontSize: "0.8rem" }}>
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      )}
    </main>
  );
}
