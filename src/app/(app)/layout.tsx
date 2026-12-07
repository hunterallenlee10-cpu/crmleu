import Link from "next/link";
import type { Announcement } from "@/app/(app)/today/announcements";
import { AnnouncementPopup } from "@/components/announcement-popup";
import { BrandName } from "@/components/brand";
import { DesktopNav, MobileNav } from "@/components/nav";
import { RepViewBanner, RepViewToggle } from "@/components/rep-view-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getTeamMembers } from "@/lib/team";
import { getTheme } from "@/lib/theme";

// Announcements the signed-in person still has to acknowledge, oldest first.
// The layout renders on every full page load (opening the app, signing in,
// refreshing), so that's when they pop up.
async function getUnreadAnnouncements() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_unread_announcements");
  // Before the migration has run, or if it fails, just don't pop anything up.
  if (error || !data?.length) return { items: [] as Announcement[], names: {} };
  const members = await getTeamMembers(supabase);
  return { items: data as Announcement[], names: Object.fromEntries(members.map((m) => [m.id, m.full_name])) };
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const [profile, theme, unread] = await Promise.all([getProfile(), getTheme(), getUnreadAnnouncements()]);

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-surface-2 light:bg-surface/80 light:backdrop-blur-md light:backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/today" className="rounded-control text-base">
            <BrandName />
          </Link>
          <DesktopNav role={profile.role} />
          <div className="flex items-center gap-1">
            <span className="mr-1 hidden text-sm text-muted lg:inline">{profile.full_name}</span>
            {(profile.role === "admin" || profile.repView) && <RepViewToggle on={Boolean(profile.repView)} />}
            <ThemeToggle initial={theme} />
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="inline-flex min-h-11 items-center rounded-control px-3 text-sm text-muted transition-colors duration-150 hover:bg-fg/[0.06] hover:text-fg sm:min-h-9"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      {profile.repView && <RepViewBanner />}
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-8 pb-28 md:pt-10 md:pb-16">{children}</main>
      <MobileNav role={profile.role} />
      {unread.items.length > 0 && <AnnouncementPopup items={unread.items} names={unread.names} />}
    </>
  );
}
