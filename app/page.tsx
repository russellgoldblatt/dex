import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main style={{ maxWidth: 480, margin: "4rem auto", padding: "0 1rem" }}>
        <h1>Dex</h1>
        <p>Log and review everything you watch, read and listen to.</p>
        <Link href="/login">Log in or sign up</Link>
      </main>
    );
  }

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  if (!profile) redirect("/onboarding");

  return (
    <main style={{ maxWidth: 480, margin: "4rem auto", padding: "0 1rem" }}>
      <h1>Dex</h1>
      <p>Signed in as @{profile.username}</p>
      <p>
        <Link href={`/u/${profile.username}`}>View your profile</Link>
      </p>
      <p>
        <Link href="/search">Search and log</Link>
      </p>
      <form action={signOut}>
        <button>Log out</button>
      </form>
    </main>
  );
}
