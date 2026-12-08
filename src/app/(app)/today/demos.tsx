"use client";

import { Check, Copy, ExternalLink, Search, SearchX } from "lucide-react";
import { useEffect, useState } from "react";
import { DEMOS, demoHost, groupDemos } from "@/lib/demos";

// Sites to show a prospect, grouped by niche. Open one, or copy its link to
// text over.
export function Demos() {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");
  const groups = groupDemos(DEMOS, query);

  // The tick goes back to a copy icon after a moment.
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(""), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
    } catch {
      // Clipboard blocked: the link is still there to open.
    }
  }

  return (
    <div>
      <div className="relative mb-3">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" strokeWidth={1.75} />
        <label htmlFor="demo-search" className="sr-only">Search demos</label>
        <input
          id="demo-search"
          type="search"
          className="input pl-9"
          placeholder="Search by niche or name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {groups.length === 0 ? (
        <div className="empty">
          <SearchX aria-hidden="true" className="empty-icon" strokeWidth={1.75} />
          <p>No demos match &ldquo;{query.trim()}&rdquo;.</p>
        </div>
      ) : (
        <div
          tabIndex={0}
          aria-label="Demos by niche"
          className="-mx-1 max-h-[min(70vh,40rem)] space-y-4 overflow-y-auto overscroll-contain rounded-control px-1 pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {groups.map((g) => (
            <section key={g.niche} aria-label={g.niche}>
              <h3 className="sticky top-0 z-10 flex items-center gap-2 bg-bg pb-1.5 text-label font-semibold">
                {g.niche} <span className="count">{g.demos.length}</span>
              </h3>
              <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                {g.demos.map((d) => (
                  <li key={d.url} className="flex items-center gap-1 pr-1.5 transition-colors duration-150 hover:bg-fg/[0.04]">
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group min-w-0 flex-1 px-3 py-2.5 -outline-offset-2"
                    >
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-fg group-hover:underline">{d.name}</span>
                        {d.live && <span className="pill pill-success">Live</span>}
                        <ExternalLink aria-hidden="true" className="size-3.5 shrink-0 text-faint" strokeWidth={1.75} />
                        <span className="sr-only">(opens in a new tab)</span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted">
                        {d.place ? `${d.place} · ` : ""}
                        {demoHost(d.url)}
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => copy(d.url)}
                      aria-label={`Copy link to ${d.name}`}
                      title="Copy link"
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted transition-colors duration-150 hover:bg-fg/[0.07] hover:text-fg sm:size-9"
                    >
                      {copied === d.url ? (
                        <Check aria-hidden="true" className="size-4 text-success" strokeWidth={2} />
                      ) : (
                        <Copy aria-hidden="true" className="size-4" strokeWidth={1.75} />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p aria-live="polite" className="sr-only">{copied ? "Link copied." : ""}</p>
        </div>
      )}
    </div>
  );
}
