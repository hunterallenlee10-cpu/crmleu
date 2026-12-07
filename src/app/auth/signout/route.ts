import { NextResponse, type NextRequest } from "next/server";
import { REP_VIEW_COOKIE } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const error = request.nextUrl.searchParams.get("error");
  const location = error ? `/login?error=${encodeURIComponent(error)}` : "/login";
  // 303 so the browser follows with a GET, even after the POST from the button.
  const response = new NextResponse(null, { status: 303, headers: { Location: location } });
  response.cookies.delete(REP_VIEW_COOKIE); // the next sign-in starts in the normal view
  return response;
}

export const GET = signOut;  // used when a deactivated user is bounced out
export const POST = signOut; // the "Sign out" button
