"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseLogForm, profileUrl } from "@/lib/logs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createLog(formData: FormData) {
  const itemId = String(formData.get("itemId") ?? "");
  if (!UUID.test(itemId)) redirect("/");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const parsed = parseLogForm(formData);
  if ("error" in parsed) redirect(`/items/${itemId}?error=${encodeURIComponent(parsed.error)}`);

  const { error } = await supabase.from("logs").insert({
    user_id: user.id,
    item_id: itemId,
    status: "done",
    ...parsed.fields,
  });
  if (error) {
    console.error("createLog failed:", error);
    redirect(`/items/${itemId}?error=${encodeURIComponent("Couldn't save your log. Please try again.")}`);
  }

  redirect(await profileUrl(supabase, user.id));
}
