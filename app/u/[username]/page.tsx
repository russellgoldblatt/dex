import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const wrap = { maxWidth: 560, margin: "4rem auto", padding: "0 1rem" } as const;

export default function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  return (
    <Suspense
      fallback={
        <main style={wrap}>
          <p>Loading…</p>
        </main>
      }
    >
      <Profile params={params} />
    </Suspense>
  );
}

async function Profile({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[a-z0-9_]{3,30}$/i.test(username)) notFound();

  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, bio, visibility")
    .eq("username", username)
    .maybeSingle();
  if (!profile) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user?.id === profile.id;

  const header = (
    <>
      <p>
        <Link href="/">Dex</Link>
      </p>
      <h1>{profile.display_name ?? `@${profile.username}`}</h1>
      {profile.display_name && <p>@{profile.username}</p>}
      {profile.bio && <p>{profile.bio}</p>}
    </>
  );

  // Row-level security already hides a private user's logs from everyone else.
  // This check is so the page says why, instead of looking empty.
  if (profile.visibility === "private" && !isOwner) {
    return (
      <main style={wrap}>
        {header}
        <p>This profile is private.</p>
      </main>
    );
  }

  const { data: logs } = await supabase
    .from("logs")
    .select("id, rating, created_at, items(id, title, year, type)")
    .eq("user_id", profile.id)
    .eq("status", "done")
    .order("created_at", { ascending: false })
    .limit(30);

  return (
    <main style={wrap}>
      {header}
      <h2>Diary</h2>
      {!logs || logs.length === 0 ? (
        <p>Nothing logged yet.</p>
      ) : (
        <ul>
          {logs.map((log) => (
            <li key={log.id}>
              {log.items && <Link href={`/items/${log.items.id}`}>{log.items.title}</Link>}
              {log.items?.year ? ` (${log.items.year})` : ""}
              {log.rating ? ` · ${log.rating / 2}/5` : ""}
              {isOwner && (
                <>
                  {" · "}
                  <Link href={`/logs/${log.id}/edit`}>Edit</Link>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
