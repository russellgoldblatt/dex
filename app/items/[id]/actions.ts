"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createLog(formData: FormData) {
  const itemId = String(formData.get("itemId") ?? "");
  if (!UUID.test(itemId)) redirect("/");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const back = (message: string): never => redirect(`/items/${itemId}?error=${encodeURIComponent(message)}`);

  // Rating is stored as half-stars: 1 = 0.5 stars, 10 = 5 stars.
  const ratingRaw = String(formData.get("rating") ?? "");
  const rating = ratingRaw === "" ? null : Number(ratingRaw);
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 10)) {
    back("Pick a rating from the list.");
  }

  const review = String(formData.get("review") ?? "").trim();
  if (review.length > 5000) back("Reviews are limited to 5,000 characters.");

  const consumedOn = String(formData.get("consumedOn") ?? "");
  if (consumedOn && !/^\d{4}-\d{2}-\d{2}$/.test(consumedOn)) back("Enter a valid date.");

  const tags = [
    ...new Set(
      String(formData.get("tags") ?? "")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (tags.length > 10 || tags.some((t) => t.length > 30)) back("Use up to 10 tags of 30 characters or fewer.");

  const { error } = await supabase.from("logs").insert({
    user_id: user.id,
    item_id: itemId,
    status: "done",
    rating,
    review: review || null,
    contains_spoilers: formData.get("spoilers") === "on",
    consumed_on: consumedOn || null,
    is_repeat: formData.get("repeat") === "on",
    tags,
  });
  if (error) {
    console.error("createLog failed:", error);
    back("Couldn't save your log. Please try again.");
  }

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  redirect(profile ? `/u/${profile.username}` : "/");
}
