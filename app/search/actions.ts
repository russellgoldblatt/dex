"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ensureItem, isSearchableType } from "@/lib/catalogue";

/** Caches the chosen result in `items` (if needed) and opens its page. */
export async function openResult(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const type = String(formData.get("type") ?? "");
  const source = String(formData.get("source") ?? "");
  const externalId = String(formData.get("externalId") ?? "");
  if (!isSearchableType(type) || !source || !externalId) redirect("/search");

  let itemId: string;
  try {
    itemId = await ensureItem(type, source, externalId);
  } catch (e) {
    console.error("openResult failed:", e);
    redirect(`/search?error=${encodeURIComponent("Couldn't load that item. Please try again.")}`);
  }

  redirect(`/items/${itemId}`);
}
