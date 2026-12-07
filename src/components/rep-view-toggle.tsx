"use client";

import { Eye } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setRepView } from "@/app/(app)/rep-view-actions";

// Admin only, in the header: flip the whole app to what a sales rep sees.
export function RepViewToggle({ on }: { on: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function flip(next: boolean) {
    setError("");
    startTransition(async () => {
      const res = await setRepView(next);
      if (res.error) return setError(res.error);
      // Reps can't open admin pages, so leave them for Today.
      if (next && pathname.startsWith("/admin")) router.push("/today");
      else router.refresh();
    });
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Rep view: see the app as a sales rep"
      title={error || (on ? "Rep view is on. Switch back to the admin view." : "See the app the way a sales rep does")}
      onClick={() => flip(!on)}
      disabled={pending}
      className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control px-2.5 text-sm transition-colors duration-150 disabled:opacity-60 sm:min-h-9 ${
        on ? "bg-accent/15 text-fg" : "text-muted hover:bg-fg/[0.06] hover:text-fg"
      }`}
    >
      <Eye aria-hidden="true" className="size-[18px] sm:hidden" strokeWidth={1.75} />
      <span className="max-sm:hidden">Rep view</span>
      <span aria-hidden="true" className={`relative h-5 w-8 shrink-0 rounded-full transition-colors duration-150 ${on ? "bg-accent" : "bg-line-strong"}`}>
        <span className={`absolute top-0.5 size-4 rounded-full transition-[left,background-color] duration-150 ${on ? "left-3.5 bg-on-accent" : "left-0.5 bg-muted"}`} />
      </span>
    </button>
  );
}

// Shown under the header while Rep view is on, so it's never forgotten.
export function RepViewBanner() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div role="status" className="border-b border-accent/30 bg-accent/10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2 text-sm">
        <p className="flex items-center gap-2">
          <Eye aria-hidden="true" className="size-4 shrink-0 text-muted" strokeWidth={1.75} />
          <span>
            <span className="font-medium">Rep view.</span>{" "}
            <span className="text-muted">You&apos;re seeing the app the way a sales rep does, with your own leads and tasks.</span>
          </span>
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await setRepView(false);
              router.refresh();
            })
          }
          className="rounded-control font-medium underline-offset-4 hover:underline disabled:opacity-60"
        >
          {pending ? "Switching…" : "Back to admin view"}
        </button>
      </div>
    </div>
  );
}
