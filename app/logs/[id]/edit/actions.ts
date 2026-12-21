"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseLogForm, profileUrl } from "@/lib/logs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateLog(formData: FormData) {
  const logId = String(formData.get("logId") ?? "");
  if (!UUID.test(logId)) redirect("/");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const fail = (message: string) => `/logs/${logId}/edit?error=${encodeURIComponent(message)}`;

  const parsed = parseLogForm(formData);
  if ("error" in parsed) redirect(fail(parsed.error));

  // updated_at has no trigger, so set it here.
  const { data, error } = await supabase
    .from("logs")
    .update({ ...parsed.fields, updated_at: new Date().toISOString() })
    .eq("id", logId)
    .eq("user_id", user.id)
    .select("id");

  if (error || !data || data.length === 0) {
    console.error("updateLog failed:", error);
    redirect(fail("Couldn't save your changes. Please try again."));
  }

  redirect(await profileUrl(supabase, user.id));
}

export async function deleteLog(formData: FormData) {
  const logId = String(formData.get("logId") ?? "");
  if (!UUID.test(logId)) redirect("/");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("logs").delete().eq("id", logId).eq("user_id", user.id);
  if (error) {
    console.error("deleteLog failed:", error);
    redirect(`/logs/${logId}/edit?error=${encodeURIComponent("Couldn't delete that log. Please try again.")}`);
  }

  redirect(await profileUrl(supabase, user.id));
}
