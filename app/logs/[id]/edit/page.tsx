import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LogFields } from "@/components/log-fields";
import { deleteLog, updateLog } from "./actions";

const wrap = { maxWidth: 560, margin: "3rem auto", padding: "0 1rem" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string }>;

export default function EditLogPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <main style={wrap}>
          <p>Loading…</p>
        </main>
      }
    >
      <EditLog params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditLog({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Filtering by user_id means someone else's log looks the same as one that doesn't exist.
  const { data: log } = await supabase
    .from("logs")
    .select("id, rating, review, contains_spoilers, consumed_on, is_repeat, tags, items(id, title, year)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!log) notFound();

  return (
    <main style={wrap}>
      <p>
        <Link href="/">Dex</Link>
      </p>
      <h1>Edit log</h1>
      {log.items && (
        <p>
          <Link href={`/items/${log.items.id}`}>{log.items.title}</Link>
          {log.items.year ? ` (${log.items.year})` : ""}
        </p>
      )}

      {error && <p role="alert">{error}</p>}

      <form action={updateLog} style={{ display: "grid", gap: "0.75rem" }}>
        <input type="hidden" name="logId" value={log.id} />
        <LogFields
          defaults={{
            rating: log.rating,
            consumedOn: log.consumed_on,
            review: log.review,
            spoilers: log.contains_spoilers,
            repeat: log.is_repeat,
            tags: log.tags,
          }}
        />
        <button>Save changes</button>
      </form>

      <details style={{ marginTop: "2rem" }}>
        <summary>Delete this log</summary>
        <p>This can&apos;t be undone.</p>
        <form action={deleteLog}>
          <input type="hidden" name="logId" value={log.id} />
          <button>Yes, delete it</button>
        </form>
      </details>
    </main>
  );
}
