"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function back(message: string): never {
  redirect(`/onboarding?error=${encodeURIComponent(message)}`);
}

export async function createProfile(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    back("Use 3 to 30 characters: letters, numbers or underscores.");
  }

  const { error } = await supabase.from("profiles").insert({ id: user.id, username });
  if (error) {
    back(error.code === "23505" ? "That username is taken." : "Couldn't create your profile. Please try again.");
  }

  redirect("/");
}
