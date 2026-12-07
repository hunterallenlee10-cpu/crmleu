import { Activity } from "lucide-react";
import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import { describeItem, money, timeAgo, type FeedItem } from "@/lib/leaderboard";

const TONE_STYLES = {
  win: "text-success",
  lost: "text-danger",
  stage: "text-fg",
  plain: "text-muted",
} as const;

// The team's latest actions, newest first. Not cut off by time, so there's
// always something here even on a slow day.
export function TeamFeed({
  items,
  meId,
  capped,
  emptyText,
}: {
  items: FeedItem[];
  meId: string;
  capped: boolean;
  emptyText?: string; // when the feed is narrowed to one person
}) {
  const now = new Date();

  if (items.length === 0) {
    return (
      <div className="empty">
        <Activity aria-hidden="true" className="empty-icon" strokeWidth={1.75} />
        <p>{emptyText ?? "Nothing yet. Log a call on one of your leads and you'll be first on the board."}</p>
      </div>
    );
  }

  return (
    // Scrolls inside its own box so a long feed doesn't stretch the page.
    <div
      tabIndex={0}
      aria-label="Team feed"
      className="-mx-1 max-h-[min(70vh,40rem)] space-y-2 overflow-y-auto overscroll-contain rounded-control px-1 pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ol className="space-y-1">
        {items.map((item) => (
          <FeedRow key={item.id} item={item} meId={meId} now={now} />
        ))}
      </ol>
      {capped && <p className="px-2 pb-1 text-xs text-muted">Showing the latest {items.length} entries.</p>}
    </div>
  );
}

function FeedRow({ item, meId, now }: { item: FeedItem; meId: string; now: Date }) {
  const line = describeItem(item);
  const who = item.user_id === meId ? "You" : item.actor_name;
  const body = (
    <>
      <span className="font-medium text-fg">{who}</span>{" "}
      <span className={TONE_STYLES[line.tone]}>{line.verb}</span>
      {line.lead && <> <span className="font-medium text-fg">{line.lead}</span></>}
      {line.suffix && <> <span className={TONE_STYLES[line.tone]}>{line.suffix}</span></>}
      {line.tone === "win" && item.deal_value != null && (
        <span className="ml-1.5 font-semibold text-success">{money(item.deal_value)}</span>
      )}
    </>
  );
  return (
    <li>
      <div
        className={`flex items-baseline justify-between gap-3 rounded-control px-2 py-1.5 text-sm transition-colors duration-150 ${
          line.tone === "win" ? "bg-success/[0.1]" : "hover:bg-fg/[0.04]"
        }`}
      >
        <p className="min-w-0">
          {item.lead_id ? (
            <Link href={`/leads/${item.lead_id}`} className="rounded-[4px] hover:underline">{body}</Link>
          ) : (
            body
          )}
        </p>
        <time dateTime={item.created_at} title={formatDateTime(item.created_at)} className="shrink-0 text-xs text-muted">
          {timeAgo(item.created_at, now)}
        </time>
      </div>
    </li>
  );
}
