import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

// Admins can switch on "Rep view" in the header to see the app the way a sales
// rep does. It can only take permissions away, never add them.
export const REP_VIEW_COOKIE = "rep_view";

// The logged-in user's profile. Redirects to /login if there isn't one,
// and signs out deactivated users. Cached for the length of one request.
// In Rep view an admin's profile comes back as a rep (with `repView` set).
export const getProfile = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, active, commission_rate, created_at")
    .eq("id", userId)
    .single<Profile>();

  if (!profile || !profile.active) redirect("/auth/signout?error=inactive");
  if (profile.role === "admin" && (await cookies()).get(REP_VIEW_COOKIE)?.value === "1") {
    return { ...profile, role: "rep", repView: true };
  }
  return profile;
});

export async function requireAdmin(): Promise<Profile> {
  const profile = await getProfile();
  if (profile.role !== "admin") redirect("/");
  return profile;
}
