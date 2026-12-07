import { Eye, Megaphone } from "lucide-react";
import { formatDateTime } from "@/lib/dates";
import { timeAgo } from "@/lib/leaderboard";
import { AnnouncementForm, DeleteAnnouncement } from "./announcement-controls";

export type Announcement = {
  id: string;
  body: string;
  author_id: string | null;
  created_at: string;
};

export type SeenCount = { seen: number; total: number };

// Posts from the admins that everyone on the team sees, newest first.
export function Announcements({
  items,
  names,
  seen,
  isAdmin,
}: {
  items: Announcement[];
  names: Record<string, string>;
  seen: Record<string, SeenCount>;
  isAdmin: boolean;
}) {
  const now = new Date();
  return (
    <div className="space-y-4">
      {isAdmin && <AnnouncementForm />}

      {items.length === 0 ? (
        <div className="empty">
          <Megaphone aria-hidden="true" className="empty-icon" strokeWidth={1.75} />
          <p>{isAdmin ? "Nothing posted yet. Anything you post here, the whole team sees." : "No announcements yet."}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id} className="rounded-card border border-line bg-surface px-4 py-3">
              <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{a.body}</p>
              <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                <span>{(a.author_id && names[a.author_id]) || "Admin"}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={a.created_at} title={formatDateTime(a.created_at)}>{timeAgo(a.created_at, now)}</time>
                {seen[a.id] && seen[a.id].total > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
                      Seen by {seen[a.id].seen} of {seen[a.id].total}
                    </span>
                  </>
                )}
                {isAdmin && <DeleteAnnouncement id={a.id} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
