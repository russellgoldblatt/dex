import { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

export interface LogFields {
  rating: number | null;
  review: string | null;
  contains_spoilers: boolean;
  consumed_on: string | null;
  is_repeat: boolean;
  tags: string[];
}

export type ParsedLog = { fields: LogFields } | { error: string };

/** Validates the log form. Shared by create and edit so the rules can't drift apart. */
export function parseLogForm(formData: FormData): ParsedLog {
  // Rating is stored as half-stars: 1 = 0.5 stars, 10 = 5 stars.
  const ratingRaw = String(formData.get("rating") ?? "");
  const rating = ratingRaw === "" ? null : Number(ratingRaw);
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 10)) {
    return { error: "Pick a rating from the list." };
  }

  const review = String(formData.get("review") ?? "").trim();
  if (review.length > 5000) return { error: "Reviews are limited to 5,000 characters." };

  const consumedOn = String(formData.get("consumedOn") ?? "");
  if (consumedOn) {
    const d = new Date(`${consumedOn}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(consumedOn) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== consumedOn) {
      return { error: "Enter a valid date." };
    }
  }

  const tags = [
    ...new Set(
      String(formData.get("tags") ?? "")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (tags.length > 10 || tags.some((t) => t.length > 30)) {
    return { error: "Use up to 10 tags of 30 characters or fewer." };
  }

  return {
    fields: {
      rating,
      review: review || null,
      contains_spoilers: formData.get("spoilers") === "on",
      consumed_on: consumedOn || null,
      is_repeat: formData.get("repeat") === "on",
      tags,
    },
  };
}

/** Where to send someone after saving: their profile, or home if they have none yet. */
export async function profileUrl(supabase: Db, userId: string) {
  const { data } = await supabase.from("profiles").select("username").eq("id", userId).maybeSingle();
  return data ? `/u/${data.username}` : "/";
}
