import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createProfile } from "./actions";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (profile) redirect("/");

  const { error } = await searchParams;

  return (
    <main style={{ maxWidth: 360, margin: "4rem auto", padding: "0 1rem" }}>
      <h1>Pick a username</h1>
      <p>Letters, numbers and underscores, 3 to 30 characters.</p>

      {error && <p role="alert">{error}</p>}

      <form action={createProfile} style={{ display: "grid", gap: "0.75rem" }}>
        <label>
          Username
          <input
            name="username"
            required
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9_]{3,30}"
            autoComplete="username"
            style={{ display: "block", width: "100%" }}
          />
        </label>
        <button>Continue</button>
      </form>
    </main>
  );
}
