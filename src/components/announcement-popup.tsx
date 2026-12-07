"use client";

import { Megaphone } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { acknowledgeAnnouncement } from "@/app/(app)/today/actions";
import type { Announcement } from "@/app/(app)/today/announcements";
import { formatDateTime } from "@/lib/dates";

// Announcements the signed-in person hasn't acknowledged yet, one at a time,
// oldest first. It covers the whole app and can't be closed (no ×, Escape or
// clicking outside); the only way past is "Got it" on each one.
export function AnnouncementPopup({
  items,
  names,
}: {
  items: Announcement[];
  names: Record<string, string>;
}) {
  const [acked, setAcked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Worked out from the props, so a fresh server render can add new ones.
  const queue = items.filter((a) => !acked.includes(a.id));
  const current = queue[0];
  const position = items.length - queue.length + 1;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !current) return;
    if (!dialog.open) dialog.showModal();
    button.current?.focus();
  }, [current]);

  if (!current) return null;

  function acknowledge() {
    const id = current.id;
    setError("");
    startTransition(async () => {
      const res = await acknowledgeAnnouncement(id);
      if (res.error) setError(res.error);
      else setAcked((prev) => [...prev, id]);
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="announcement-popup-title"
      aria-describedby="announcement-popup-body"
      // Escape fires "cancel"; stop it so the dialog stays up.
      onCancel={(e) => e.preventDefault()}
      // Some browsers close on a second Escape anyway. Put it straight back.
      onClose={(e) => {
        if (queue.length > 0) e.currentTarget.showModal();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-modal border border-line-strong bg-surface p-0 text-fg shadow-float backdrop:bg-bg/80 backdrop:backdrop-blur-sm motion-safe:animate-pop-in"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
            <Megaphone aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 id="announcement-popup-title" className="text-base font-semibold">
              New announcement
            </h2>
            <p className="text-xs text-muted">
              {(current.author_id && names[current.author_id]) || "Admin"}
              <span aria-hidden="true"> · </span>
              <time dateTime={current.created_at}>{formatDateTime(current.created_at)}</time>
            </p>
          </div>
          {items.length > 1 && (
            <span className="ml-auto shrink-0 text-xs text-muted tabular-nums">
              {position} of {items.length}
            </span>
          )}
        </div>

        <p
          id="announcement-popup-body"
          className="max-h-[50vh] overflow-y-auto text-sm leading-relaxed break-words whitespace-pre-wrap"
        >
          {current.body}
        </p>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <button ref={button} type="button" onClick={acknowledge} disabled={pending} className="btn btn-primary w-full">
          {pending ? "Saving…" : queue.length > 1 ? "Got it, next" : "Got it"}
        </button>
      </div>
    </dialog>
  );
}
