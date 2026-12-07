"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getProfile, REP_VIEW_COOKIE } from "@/lib/auth";

// Admins only: turn Rep view on or off. Lasts until the browser is closed.
export async function setRepView(on: boolean): Promise<{ error?: string }> {
  const profile = await getProfile();
  if (profile.role !== "admin" && !profile.repView) return { error: "Only admins can switch views." };

  const jar = await cookies();
  if (on) jar.set(REP_VIEW_COOKIE, "1", { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  else jar.delete(REP_VIEW_COOKIE);

  revalidatePath("/", "layout");
  return {};
}
