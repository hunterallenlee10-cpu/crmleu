import { formatDate } from "@/lib/dates";
import { STATUS_LABEL, STATUS_PILL, timelineInfo, type VentureStatus } from "@/lib/ventures";

// Small display pieces shared by the map and its panel.

export function StatusPill({ status }: { status: VentureStatus }) {
  return <span className={`pill shrink-0 ${STATUS_PILL[status]}`}>{STATUS_LABEL[status]}</span>;
}

// A venture's timeline is switched off when it has neither date.
export function hasTimeline(v: { startDate: string | null; targetDate: string | null }) {
  return Boolean(v.startDate || v.targetDate);
}

// "Jan 1 → Dec 31 · 70 days left", with a bar showing how much time has gone.
export function Timeline({
  start,
  target,
  today,
  bar = true,
}: {
  start: string | null;
  target: string | null;
  today: string;
  bar?: boolean;
}) {
  if (!start && !target) return <p className="text-sm text-faint">No timeline yet</p>;
  const { fraction, note, late } = timelineInfo(start, target, today);
  const range = start && target
    ? `${formatDate(start, today)} → ${formatDate(target, today)}`
    : start
      ? `From ${formatDate(start, today)}`
      : `Target ${formatDate(target!, today)}`;
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap gap-x-2 text-sm">
        <span>{range}</span>
        {note && <span className={late ? "font-medium text-danger" : "text-muted"}>· {note}</span>}
      </p>
      {bar && fraction !== null && (
        <div className="relative h-1.5 rounded-full bg-line" aria-hidden="true">
          <div
            className={`h-full rounded-full ${late ? "bg-danger/70" : "bg-fg/25"}`}
            style={{ width: `${Math.round(fraction * 100)}%` }}
          />
          <span
            className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-fg"
            style={{ left: `${Math.round(fraction * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}
