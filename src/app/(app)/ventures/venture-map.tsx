"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LABEL_SIZES, MAP, RINGS, RING_WIDTH, VIEWBOX, labelPlacement, polar, ringStart, shortLabel, spokeAngle } from "@/lib/venture-map";
import { STATUS_COLOR, STATUS_LABEL, VENTURE_STATUSES } from "@/lib/ventures";
import { StatusPill, Timeline, hasTimeline } from "./bits";
import { VentureForm, type Person, type VentureDetails } from "./venture-forms";

export type MapVenture = VentureDetails & { leadColor: string };
type Selection = { mode: "overview" } | { mode: "venture"; id: string; editing?: boolean };

type Bubble = { id: string; left: number; top: number; width: number; above: boolean };

const BUBBLE_WIDTH = 304;
// Below Tailwind's md breakpoint the map draws its bigger phone labels.
const PHONE_QUERY = "(max-width: 767px)";

// Faint stars behind the map. Seeded, so the server and the browser draw the same sky.
const STARS = (() => {
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 110 }, (_, i) => ({
    x: Math.round(VIEWBOX.x + rand() * VIEWBOX.width),
    y: Math.round(VIEWBOX.y + rand() * VIEWBOX.height),
    r: Math.round((0.5 + rand() * 1.1) * 10) / 10,
    o: Math.round((0.12 + rand() * 0.45) * 100) / 100,
    twinkle: i % 3 === 0,
    delay: Math.round(rand() * 60) / 10,
  }));
})();

const SPOKE_GRADIENTS = [
  { id: "vmap-spoke", color: "var(--color-accent)", from: 0.95, to: 0.3 },
  { id: "vmap-spoke-idle", color: "var(--color-faint)", from: 0.8, to: 0.3 },
  { id: "vmap-spoke-lit", color: "var(--color-accent-strong)", from: 1, to: 0.7 },
];

// The slice of the map that belongs to one venture; it lights up with the venture.
function wedgePath(angle: number, count: number) {
  const half = Math.min(Math.PI / Math.max(count, 1), Math.PI / 3) - 0.015;
  const [a, b, c, d] = [
    polar(MAP.innerRadius, angle - half),
    polar(MAP.outerRadius, angle - half),
    polar(MAP.outerRadius, angle + half),
    polar(MAP.innerRadius, angle + half),
  ];
  return `M${a.x} ${a.y}L${b.x} ${b.y}A${MAP.outerRadius} ${MAP.outerRadius} 0 0 1 ${c.x} ${c.y}L${d.x} ${d.y}A${MAP.innerRadius} ${MAP.innerRadius} 0 0 0 ${a.x} ${a.y}Z`;
}

const listNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "");

// "Run by Ann with Bob and Cat", for the overview list.
function runByLine(v: MapVenture) {
  const co = listNames(v.coLeads.map((c) => c.name));
  if (v.lead) return `Run by ${v.lead}${co ? ` with ${co}` : ""}`;
  return co ? `Co-led by ${co}` : "No one running it yet";
}

// The lead, then any co-leads, each with their colour. Rows of a <dl>.
function RunBy({ venture, className = "" }: { venture: MapVenture; className?: string }) {
  const dot = (color: string) => <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: color }} />;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <dt className="text-xs text-muted">Lead</dt>
        <dd className={`flex min-w-0 items-center gap-1.5 font-medium ${className}`}>
          {venture.lead ? (
            <>
              {dot(venture.leadColor)}
              <span className="truncate">{venture.lead}</span>
            </>
          ) : (
            <span className="font-normal text-faint">No one yet</span>
          )}
        </dd>
      </div>
      {venture.coLeads.length > 0 && (
        <div className="flex items-start justify-between gap-3">
          <dt className="text-xs text-muted">Co-leads</dt>
          <dd className={`flex min-w-0 flex-wrap justify-end gap-x-3 gap-y-1 font-medium ${className}`}>
            {venture.coLeads.map((c) => (
              <span key={c.id} className="flex min-w-0 items-center gap-1.5">
                {dot(c.color)}
                <span className="truncate">{c.name}</span>
              </span>
            ))}
          </dd>
        </div>
      )}
    </>
  );
}

// The Ventures map: each venture is a branch around LEU, with a beacon in its
// status colour at the tip. Hovering a venture's name opens a bubble with what
// it is, its lead and co-leads and its timeline. The side panel shows an
// overview or one venture (editable by admins).
export function VentureMap({
  ventures,
  people,
  isAdmin,
  today,
}: {
  ventures: MapVenture[];
  people: Person[]; // active team members, for picking leads
  isAdmin: boolean;
  today: string;
}) {
  const [sel, setSel] = useState<Selection>({ mode: "overview" });
  const [picks, setPicks] = useState(0); // remounts the venture panel on each pick
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const timer = closeTimer;
    return () => window.clearTimeout(timer.current);
  }, []);

  const ventureById = (id: string) => ventures.find((v) => v.id === id);
  const selectedVenture = sel.mode === "venture" ? sel.id : undefined;

  function select(next: Selection) {
    setBubble(null);
    setSel(next);
    setPicks((n) => n + 1);
    // Below the wide layout the panel sits under the map, so bring it into view.
    if (next.mode !== "overview" && window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  // The bubble opens beside the venture's name, on the side facing the core.
  function openBubble(index: number, id: string) {
    window.clearTimeout(closeTimer.current);
    const stage = stageRef.current?.getBoundingClientRect();
    const svg = svgRef.current?.getBoundingClientRect();
    if (!stage || !svg) return;
    const scale = svg.width / VIEWBOX.width;
    const angle = spokeAngle(index, ventures.length);
    const label = labelPlacement(angle, window.matchMedia(PHONE_QUERY).matches);
    const x = svg.left - stage.left + (label.x - VIEWBOX.x) * scale;
    const y = svg.top - stage.top + (label.y - VIEWBOX.y) * scale;
    const width = Math.min(BUBBLE_WIDTH, stage.width - 16);
    const left = label.anchor === "start" ? x - 24 : label.anchor === "end" ? x - width + 24 : x - width / 2;
    const above = Math.sin(angle) >= 0;
    const middle = label.anchor === "middle";
    const top = above ? y - (middle ? 4 : 26) * scale - 6 : y + (middle ? 6 : 24) * scale + 6;
    setBubble({ id, left: Math.min(Math.max(left, 8), stage.width - width - 8), top, width, above });
  }
  function closeBubbleSoon() {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setBubble(null), 220);
  }
  function keepBubble() {
    window.clearTimeout(closeTimer.current);
  }

  const bubbleVenture = bubble ? ventureById(bubble.id) : undefined;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-stretch">
      <div ref={stageRef} className="relative rounded-card border border-line bg-surface">
        <div
          className="vmap-sky relative overflow-hidden rounded-t-card"
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty("--mx", `${Math.round(e.clientX - box.left)}px`);
            e.currentTarget.style.setProperty("--my", `${Math.round(e.clientY - box.top)}px`);
          }}
        >
          <div aria-hidden="true" className="vmap-spotlight" />
          <div aria-hidden="true" className="vmap-sweep" />
          <svg
            ref={svgRef}
            viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
            className="relative block h-auto w-full select-none"
            role="group"
            aria-label="Ventures map: LEU's ventures"
          >
            <defs>
              <radialGradient id="leu-core-glow">
                <stop offset="0%" style={{ stopColor: "var(--color-accent)", stopOpacity: 0.3 }} />
                <stop offset="55%" style={{ stopColor: "var(--color-accent)", stopOpacity: 0.07 }} />
                <stop offset="100%" style={{ stopColor: "var(--color-accent)", stopOpacity: 0 }} />
              </radialGradient>
              {/* Spokes are brightest by the core and fade toward the tip. */}
              {SPOKE_GRADIENTS.map((g) => (
                <radialGradient key={g.id} id={g.id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={MAP.outerRadius}>
                  <stop offset="26%" style={{ stopColor: g.color, stopOpacity: g.from }} />
                  <stop offset="100%" style={{ stopColor: g.color, stopOpacity: g.to }} />
                </radialGradient>
              ))}
              <radialGradient id="vmap-wedge" gradientUnits="userSpaceOnUse" cx={0} cy={0} r={MAP.outerRadius}>
                <stop offset="26%" style={{ stopColor: "var(--color-accent)", stopOpacity: 0 }} />
                <stop offset="100%" style={{ stopColor: "var(--color-accent)", stopOpacity: 0.13 }} />
              </radialGradient>
              {VENTURE_STATUSES.map((st) => (
                <radialGradient key={st} id={`vmap-halo-${st}`}>
                  <stop offset="0%" style={{ stopColor: STATUS_COLOR[st], stopOpacity: 0.55 }} />
                  <stop offset="45%" style={{ stopColor: STATUS_COLOR[st], stopOpacity: 0.14 }} />
                  <stop offset="100%" style={{ stopColor: STATUS_COLOR[st], stopOpacity: 0 }} />
                </radialGradient>
              ))}
            </defs>

            {/* A quiet night sky, on the dark theme only */}
            <g aria-hidden="true" className="fill-fg light:hidden">
              {STARS.map((s, i) => (
                <circle
                  key={i}
                  cx={s.x}
                  cy={s.y}
                  r={s.r}
                  className={s.twinkle ? "vmap-twinkle" : undefined}
                  style={{ opacity: s.o, animationDelay: s.twinkle ? `-${s.delay}s` : undefined }}
                />
              ))}
            </g>

            {/* Rings around the core */}
            <g aria-hidden="true">
              {Array.from({ length: RINGS - 1 }, (_, k) => k + 1).map((b) => (
                <circle
                  key={b}
                  r={ringStart(b)}
                  className="vmap-ring fill-none stroke-line-strong"
                  strokeWidth={1}
                  strokeOpacity={0.75}
                  style={{ animationDelay: `${b * 90}ms` }}
                />
              ))}
              {/* The rim: an instrument dial that turns slowly, and a dashed orbit turning the other way. */}
              <circle
                r={MAP.outerRadius}
                className="vmap-ring fill-none stroke-accent"
                strokeWidth={1.2}
                strokeOpacity={0.45}
                style={{ animationDelay: `${RINGS * 90}ms` }}
              />
              <g className="vmap-fade" style={{ animationDelay: "700ms" }}>
                <circle
                  r={MAP.outerRadius + 7}
                  className="vmap-turn fill-none stroke-muted"
                  strokeWidth={5}
                  strokeOpacity={0.5}
                  pathLength={720}
                  strokeDasharray="0.6 9.4"
                />
                <circle
                  r={MAP.outerRadius + 9}
                  className="vmap-turn fill-none stroke-accent"
                  strokeWidth={9}
                  strokeOpacity={0.55}
                  pathLength={720}
                  strokeDasharray="0.8 59.2"
                />
                <circle
                  r={ringStart(2) + RING_WIDTH / 2}
                  className="vmap-turn-back fill-none stroke-accent"
                  strokeWidth={1}
                  strokeOpacity={0.16}
                  strokeDasharray="2 14"
                />
              </g>
            </g>

            <g className="vmap-spokes">
              {ventures.map((v, i) => {
                const a = spokeAngle(i, ventures.length);
                // A venture that's running gets a solid, brighter branch.
                const running = v.status === "live" || v.status === "building";
                const isSel = selectedVenture === v.id;
                const lit = isSel || bubble?.id === v.id;
                const leadFirst = v.lead?.split(" ")[0];
                const countText = leadFirst ? shortLabel(leadFirst, 10) : "No lead yet";
                const status = STATUS_LABEL[v.status];
                const statusColor = STATUS_COLOR[v.status];
                // Computers and phones get the same label, sized for each screen.
                // Computers also spell out the status; phones rely on the beacon.
                const labels = (["desktop", "phone"] as const).map((size) => {
                  const sz = LABEL_SIZES[size];
                  const place = labelPlacement(a, size === "phone");
                  const shown = shortLabel(v.name, sz.maxChars);
                  const withStatus = size === "desktop";
                  const countLen = countText.length + (withStatus ? status.length + 3 : 0);
                  // A rough box around the name so hovering anywhere on it opens the bubble.
                  const boxW = Math.max(shown.length * sz.name * 0.57, countLen * sz.count * 0.53) + 20;
                  const boxX = Math.round(
                    place.anchor === "start" ? place.x - 10 : place.anchor === "end" ? place.x - boxW + 10 : place.x - boxW / 2,
                  );
                  return { size, sz, place, shown, boxW, boxX, withStatus };
                });
                const { x: x1, y: y1 } = polar(MAP.innerRadius - 2, a);
                const { x: x2, y: y2 } = polar(MAP.outerRadius, a);
                const width = v.status === "live" ? 3.4 : running ? 2.5 : 1.4;
                const line = { x1, y1, x2, y2, strokeLinecap: "round" as const };
                // Work flows down a venture that's running: quicker when it's live.
                const flow = v.status === "live" ? 3.4 : v.status === "building" ? 6 : 0;
                const enter = { animationDelay: `${250 + i * 70}ms` };
                return (
                  <g key={v.id} className="vmap-venture group" data-lit={lit || undefined}>
                    <path d={wedgePath(a, ventures.length)} fill="url(#vmap-wedge)" className="vmap-wedge" aria-hidden="true" />
                    <g
                      role="button"
                      tabIndex={0}
                      aria-label={`${v.name}, ${status}: ${countText}. Open details`}
                      className="cursor-pointer outline-none"
                      onClick={() => select({ mode: "venture", id: v.id })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select({ mode: "venture", id: v.id }); }
                      }}
                      onFocus={() => openBubble(i, v.id)}
                      onBlur={closeBubbleSoon}
                    >
                      <line {...line} stroke="transparent" strokeWidth={24} className="max-md:[stroke-width:56px]" />
                      <g className="vmap-fade" style={enter}>
                        <line
                          {...line}
                          stroke={`url(#${running ? "vmap-spoke" : "vmap-spoke-idle"})`}
                          strokeWidth={width}
                          strokeDasharray={running ? undefined : "3 8"}
                          strokeOpacity={running ? 0.75 : 0.9}
                        />
                        <line {...line} stroke="url(#vmap-spoke-lit)" strokeWidth={width + 0.6} className="vmap-lit" />
                        {flow > 0 && (
                          <g aria-hidden="true" style={{ stroke: statusColor }}>
                            {[0, 0.5].map((offset) => (
                              <g key={offset}>
                                <line
                                  {...line}
                                  pathLength={100}
                                  strokeDasharray="7 93"
                                  strokeWidth={width + 5}
                                  strokeOpacity={0.16}
                                  className="vmap-flow"
                                  style={{ animationDuration: `${flow}s`, animationDelay: `-${((i * 0.37 + offset) % 1) * flow}s` }}
                                />
                                <line
                                  {...line}
                                  pathLength={100}
                                  strokeDasharray="5 95"
                                  strokeWidth={Math.max(width, 2.2)}
                                  className="vmap-flow"
                                  style={{ animationDuration: `${flow}s`, animationDelay: `-${((i * 0.37 + offset) % 1) * flow}s` }}
                                />
                              </g>
                            ))}
                          </g>
                        )}
                      </g>

                      {/* The venture's beacon at the tip of its spoke, in its status colour. */}
                      <g transform={`translate(${x2} ${y2})`} aria-hidden="true">
                        <g className="vmap-pop" style={enter}>
                          <g className="origin-center [transform-box:fill-box] max-md:scale-150">
                            <circle
                              r={26}
                              fill={`url(#vmap-halo-${v.status})`}
                              className={v.status === "live" ? "vmap-breathe" : undefined}
                              opacity={v.status === "idea" ? 0.5 : 1}
                            />
                            {v.status === "live" && (
                              <circle
                                r={7}
                                style={{ fill: statusColor }}
                                className="origin-center [transform-box:fill-box] motion-safe:animate-beacon-ping"
                              />
                            )}
                            {v.status === "building" && (
                              <circle
                                r={12.5}
                                style={{ stroke: statusColor }}
                                className="vmap-orbit fill-none"
                                strokeWidth={1.5}
                                strokeLinecap="round"
                                strokeDasharray="6 7.1"
                              />
                            )}
                            {v.status === "paused" && (
                              <circle r={12.5} style={{ stroke: statusColor }} className="fill-none" strokeWidth={1.2} strokeOpacity={0.5} />
                            )}
                            <circle
                              r={7}
                              style={v.status === "idea" ? { stroke: statusColor } : { fill: statusColor }}
                              className={v.status === "idea" ? "fill-surface" : "stroke-surface"}
                              strokeWidth={v.status === "idea" ? 2.4 : 1.5}
                            />
                            {v.status !== "idea" && <circle cx={-2.2} cy={-2.4} r={2} className="fill-white" opacity={0.5} />}
                          </g>
                        </g>
                      </g>

                      {labels.map(({ size, sz, place, shown, boxW, boxX, withStatus }) => (
                        <g
                          key={size}
                          className={`vmap-fade ${size === "phone" ? "md:hidden" : "max-md:hidden"}`}
                          style={enter}
                          onPointerEnter={() => openBubble(i, v.id)}
                          onPointerLeave={closeBubbleSoon}
                        >
                          <rect
                            x={boxX}
                            y={place.nameY - sz.name - 2}
                            width={boxW}
                            height={place.countY - place.nameY + sz.name + 12}
                            rx={10}
                            className={`fill-fg stroke-fg transition-[fill-opacity,stroke-opacity] duration-300 ${
                              lit
                                ? "[fill-opacity:0.07] [stroke-opacity:0.16]"
                                : "[fill-opacity:0] [stroke-opacity:0] group-hover:[fill-opacity:0.05] group-hover:[stroke-opacity:0.1]"
                            }`}
                            strokeWidth={1}
                          />
                          <text
                            x={place.x}
                            y={place.nameY}
                            textAnchor={place.anchor}
                            style={{ fontSize: sz.name }}
                            className={`font-semibold transition-colors duration-300 group-hover:fill-accent-strong group-focus-within:fill-accent-strong ${
                              lit ? "fill-accent-strong" : "fill-fg"
                            }`}
                          >
                            {shown}
                          </text>
                          <text x={place.x} y={place.countY} textAnchor={place.anchor} style={{ fontSize: sz.count }} className="fill-muted">
                            {withStatus && (
                              <>
                                <tspan style={{ fill: statusColor }} className="font-semibold">{status}</tspan>
                                {" · "}
                              </>
                            )}
                            {countText}
                          </text>
                        </g>
                      ))}
                    </g>
                  </g>
                );
              })}
            </g>

            <g
              role="button"
              tabIndex={0}
              aria-label="LEU overview"
              className="cursor-pointer outline-none"
              onClick={() => select({ mode: "overview" })}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select({ mode: "overview" }); }
              }}
            >
              <circle r={170} fill="url(#leu-core-glow)" className="vmap-breathe" />
              {/* The hub: platinum arcs turning around the logo, with a satellite on the outer one. */}
              <g aria-hidden="true" className="vmap-pop fill-none stroke-accent-strong" style={{ animationDelay: "120ms" }}>
                <circle r={MAP.coreRadius + 8} strokeWidth={1} strokeOpacity={0.22} />
                <circle
                  r={MAP.coreRadius + 8}
                  className="vmap-orbit-slow"
                  strokeWidth={2}
                  strokeOpacity={0.85}
                  strokeLinecap="round"
                  pathLength={360}
                  strokeDasharray="70 50 26 94 44 76"
                />
                <g className="vmap-turn-back-fast">
                  <circle r={MAP.coreRadius + 17} strokeWidth={1} strokeOpacity={0.4} strokeDasharray="1.5 7" />
                  <circle cx={MAP.coreRadius + 17} r={2.6} className="fill-accent-strong stroke-none" />
                  <circle cx={-(MAP.coreRadius + 17)} r={1.6} className="fill-accent stroke-none" />
                </g>
              </g>
              {/* The LEU logo, floating. Silver on dark, gold on light (see .logo-dark / .logo-light). */}
              <circle r={MAP.coreRadius} fill="transparent" />
              <g className="vmap-pop">
                <g className="motion-safe:animate-leu-float">
                  <image
                    href="/brand/leu-logo-silver.webp"
                    x={-50}
                    y={-40}
                    width={100}
                    height={97}
                    className="logo-dark drop-shadow-[0_10px_14px_rgb(0_0_0_/_0.55)]"
                  />
                  <image
                    href="/brand/leu-logo-gold.webp"
                    x={-50}
                    y={-40}
                    width={100}
                    height={94}
                    className="logo-light drop-shadow-[0_10px_14px_rgb(15_27_45_/_0.25)]"
                  />
                </g>
              </g>
            </g>

          </svg>
        </div>

        {bubble && bubbleVenture && (
          <VentureBubble
            venture={bubbleVenture}
            isAdmin={isAdmin}
            today={today}
            style={{
              left: bubble.left,
              top: bubble.top,
              width: bubble.width,
              transform: bubble.above ? "translateY(-100%)" : undefined,
            }}
            onEnter={keepBubble}
            onLeave={closeBubbleSoon}
            onOpen={(editing) => select({ mode: "venture", id: bubbleVenture.id, editing })}
          />
        )}

        <div className="flex flex-col gap-1.5 border-t border-line px-5 py-3 text-xs text-muted">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {VENTURE_STATUSES.map((st) => (
              <span key={st} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`size-2.5 rounded-full ${st === "idea" ? "border-2 bg-surface" : ""}`}
                  style={st === "idea" ? { borderColor: STATUS_COLOR[st] } : { background: STATUS_COLOR[st] }}
                />
                {STATUS_LABEL[st]}
              </span>
            ))}
          </span>
          <span className="text-faint">
            <span className="max-md:hidden">Hover a venture for details</span>
            <span className="md:hidden">Tap a venture for details</span>
          </span>
        </div>
      </div>

      <aside
        ref={panelRef}
        className="card space-y-5 lg:h-0 lg:min-h-full lg:overflow-y-auto lg:overscroll-contain"
        aria-live="polite"
      >
        {sel.mode === "venture" && ventureById(sel.id) ? (
          <VenturePanel
            key={`${sel.id}-${picks}`}
            venture={ventureById(sel.id)!}
            people={people}
            isAdmin={isAdmin}
            startEditing={Boolean(sel.editing)}
            today={today}
            onBack={() => select({ mode: "overview" })}
          />
        ) : (
          <OverviewPanel ventures={ventures} isAdmin={isAdmin} onPickVenture={(id) => select({ mode: "venture", id })} />
        )}
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The hover bubble
// ---------------------------------------------------------------------------

function VentureBubble({
  venture,
  isAdmin,
  today,
  style,
  onEnter,
  onLeave,
  onOpen,
}: {
  venture: MapVenture;
  isAdmin: boolean;
  today: string;
  style: React.CSSProperties;
  onEnter: () => void;
  onLeave: () => void;
  onOpen: (editing: boolean) => void;
}) {
  const empty =
    !venture.description && !venture.leadId && !venture.coLeads.length && !venture.startDate && !venture.targetDate;
  return (
    <div
      role="dialog"
      aria-label={venture.name}
      className="absolute z-20 space-y-3 rounded-card border border-line bg-surface-2 p-4 text-sm shadow-float"
      style={style}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold break-words">{venture.name}</p>
        <StatusPill status={venture.status} />
      </div>

      {venture.description ? (
        <p className="line-clamp-4 whitespace-pre-line break-words text-muted">{venture.description}</p>
      ) : isAdmin ? (
        <button type="button" onClick={() => onOpen(true)} className="text-left text-accent-strong hover:underline">
          + Add what this venture is
        </button>
      ) : (
        <p className="text-faint">No description yet.</p>
      )}

      <dl className="space-y-2.5 border-t border-line pt-3">
        <RunBy venture={venture} />
        {hasTimeline(venture) && (
          <div className="space-y-1">
            <dt className="text-xs text-muted">Timeline</dt>
            <dd>
              <Timeline start={venture.startDate} target={venture.targetDate} today={today} />
            </dd>
          </div>
        )}
      </dl>

      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => onOpen(false)} className="btn btn-secondary min-h-9 flex-1 text-label">
          Open
        </button>
        {isAdmin && (
          <button type="button" onClick={() => onOpen(true)} className="btn btn-primary min-h-9 flex-1 text-label">
            {empty ? "Fill in details" : "Edit"}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Side panel
// ---------------------------------------------------------------------------

function OverviewPanel({
  ventures,
  isAdmin,
  onPickVenture,
}: {
  ventures: MapVenture[];
  isAdmin: boolean;
  onPickVenture: (id: string) => void;
}) {
  if (!ventures.length) {
    return (
      <div className="space-y-3">
        <h2 className="section-title">Overview</h2>
        <p className="text-sm text-muted">There are no ventures yet, so the map is empty.</p>
        {isAdmin && <Link href="/ventures/manage" className="btn btn-secondary">Add ventures</Link>}
      </div>
    );
  }

  return (
    <>
      <div>
        <h2 className="section-title">Overview</h2>
        <p className="mt-0.5 text-sm text-muted">
          {ventures.length} venture{ventures.length === 1 ? "" : "s"}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        {VENTURE_STATUSES.map((st) => (
          <Stat key={st} label={STATUS_LABEL[st]} value={ventures.filter((v) => v.status === st).length} />
        ))}
      </dl>

      <section className="space-y-1.5">
        <h3 className="group-title">Ventures</h3>
        <ul className="-mx-2">
          {ventures.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onPickVenture(v.id)}
                className="block w-full space-y-1.5 rounded-control px-2 py-2 text-left hover:bg-surface-2"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{v.name}</span>
                  <StatusPill status={v.status} />
                </span>
                <span className="block text-xs text-muted">{runByLine(v)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function VenturePanel({
  venture,
  people,
  isAdmin,
  startEditing,
  today,
  onBack,
}: {
  venture: MapVenture;
  people: Person[];
  isAdmin: boolean;
  startEditing: boolean;
  today: string;
  onBack: () => void;
}) {
  const [editing, setEditing] = useState(isAdmin && startEditing);

  return (
    <>
      <BackButton onClick={onBack}>Overview</BackButton>
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <h2 className="section-title break-words">{venture.name}</h2>
          <StatusPill status={venture.status} />
        </div>
        {!editing &&
          (venture.description ? (
            <p className="whitespace-pre-line break-words text-sm text-muted">{venture.description}</p>
          ) : (
            <p className="text-sm text-faint">No description yet.</p>
          ))}
      </div>

      {editing ? (
        <VentureForm venture={venture} people={people} autoFocus onDone={() => setEditing(false)} />
      ) : (
        <>
          <dl className="space-y-3">
            <RunBy venture={venture} className="text-sm" />
            {hasTimeline(venture) && (
              <div className="space-y-1">
                <dt className="text-xs text-muted">Timeline</dt>
                <dd>
                  <Timeline start={venture.startDate} target={venture.targetDate} today={today} />
                </dd>
              </div>
            )}
          </dl>
          {isAdmin && (
            <button type="button" onClick={() => setEditing(true)} className="btn btn-secondary w-full">
              Edit details
            </button>
          )}
        </>
      )}

    </>
  );
}

function BackButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="block text-sm text-muted hover:text-fg">
      ← {children}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse rounded-control border border-line bg-bg px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
    </div>
  );
}
