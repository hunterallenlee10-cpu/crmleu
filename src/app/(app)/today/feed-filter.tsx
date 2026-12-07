"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export type FeedPerson = { id: string; name: string };

// "Show activity from": everyone, or one person. Lives in the URL (?feed=)
// like the leaderboard's period, so a refresh or the back button keeps it.
export function FeedFilter({ value, people }: { value: string; people: FeedPerson[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function pick(id: string) {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("feed", id);
    else next.delete("feed");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return (
    <div className="mb-3">
      <label htmlFor="feed-person" className="sr-only">Show activity from</label>
      <select
        id="feed-person"
        className={`input transition-opacity ${pending ? "opacity-60" : ""}`}
        value={value}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">Everyone</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
    </div>
  );
}
