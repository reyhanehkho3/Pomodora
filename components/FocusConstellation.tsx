"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  buildConstellation,
  CONSTELLATIONS,
  type PlacedStar,
} from "@/lib/constellation";
import { plural } from "@/lib/format";
import type { FocusSession } from "@/lib/sessions";
import type { Space, SpaceColor } from "@/lib/spaces";
import type { Task } from "@/lib/tasks";

const AMBIENT_DUST = [
  [36, 48, 0.9],
  [92, 212, 1.1],
  [164, 40, 0.8],
  [214, 152, 0.9],
  [280, 198, 1.0],
  [318, 42, 0.8],
  [446, 36, 1.1],
  [486, 158, 0.8],
  [560, 56, 1.0],
  [608, 114, 0.75],
  [718, 46, 1.1],
  [726, 224, 0.9],
  [48, 356, 0.9],
  [196, 368, 1.0],
  [380, 366, 0.85],
  [496, 246, 0.9],
  [554, 372, 1.0],
  [674, 372, 0.8],
  [44, 152, 0.75],
  [258, 294, 0.85],
  [428, 290, 0.8],
  [514, 96, 0.95],
  [650, 296, 0.85],
  [734, 158, 0.8],
  [140, 306, 0.75],
  [312, 250, 0.7],
  [468, 210, 0.75],
  [592, 240, 0.7],
] as const;

const STAR_COLOR_VAR: Record<SpaceColor, string> = {
  coral: "var(--space-coral)",
  teal: "var(--space-teal)",
  blue: "var(--space-blue)",
  amber: "var(--space-amber)",
  purple: "var(--space-purple)",
};

function formatStarDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function FocusConstellation({
  sessions,
  tasks = [],
  spaces = [],
}: {
  sessions: FocusSession[];
  tasks?: Task[];
  spaces?: Space[];
}) {
  const atlas = useMemo(() => buildConstellation(sessions), [sessions]);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const taskById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks]
  );
  const spaceById = useMemo(
    () => new Map(spaces.map((space) => [space.id, space])),
    [spaces]
  );

  function spaceForSession(session: FocusSession): Space | null {
    if (session.spaceId) {
      const space = spaceById.get(session.spaceId);
      if (space) return space;
    }
    if (session.taskId) {
      const task = taskById.get(session.taskId);
      if (task?.spaceId) return spaceById.get(task.spaceId) ?? null;
    }
    return null;
  }

  function starColor(star: PlacedStar): string {
    const space = spaceForSession(star.session);
    return space ? STAR_COLOR_VAR[space.color] : "var(--sky-star-default)";
  }

  const activeStar =
    selectedIndex !== null && atlas.stars[selectedIndex]
      ? atlas.stars[selectedIndex]
      : null;

  const activeTask = activeStar?.session.taskId
    ? taskById.get(activeStar.session.taskId) ?? null
    : null;
  const activeSpace = activeStar ? spaceForSession(activeStar.session) : null;

  const nextMilestone = atlas.nextConstellation;
  const progressPct = nextMilestone
    ? Math.round((nextMilestone.unlockedCount / nextMilestone.totalStars) * 100)
    : 100;

  return (
    <section className="sky" aria-labelledby="sky-title">
      <div className="sky-head">
        <div className="sky-head-copy">
          <p className="sky-eyebrow">Focus Atlas</p>
          <h2 id="sky-title">Your constellation map</h2>
          <p className="sky-lead">
            {atlas.completed === 0
              ? "Each finished session ignites a star colored by its space."
              : "Every completed focus session becomes a star in your personal sky."}
          </p>
        </div>
        <div className="sky-metrics" aria-live="polite">
          <div className="sky-metric">
            <span className="sky-metric-value">{atlas.completed}</span>
            <span className="sky-metric-label">
              {atlas.completed === 1 ? "star" : "stars"}
            </span>
          </div>
          <span className="sky-metric-sep" aria-hidden="true" />
          <div className="sky-metric">
            <span className="sky-metric-value">
              {atlas.unlockedConstellations}/{CONSTELLATIONS.length}
            </span>
            <span className="sky-metric-label">chart</span>
          </div>
        </div>
      </div>

      <div className="sky-canvas-wrap">
        <svg
          viewBox="0 0 760 400"
          role="img"
          aria-labelledby="sky-svg-title sky-svg-desc"
          className="sky-art"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedIndex(null);
          }}
        >
          <title id="sky-svg-title">Focus constellation atlas</title>
          <desc id="sky-svg-desc">
            {atlas.completed === 0
              ? "An unmapped celestial chart waiting for your first focus session."
              : `A constellation map containing ${plural(atlas.completed, "star")} across ${atlas.unlockedConstellations} completed constellations.`}
          </desc>
          <defs>
            <radialGradient id="sky-bg" cx="50%" cy="48%" r="72%">
              <stop offset="0%" stopColor="var(--sky-center)" />
              <stop offset="100%" stopColor="var(--sky-edge)" />
            </radialGradient>
            <radialGradient id="sky-nebula-a" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="sky-nebula-b" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--long)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--long)" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="sky-nebula-c" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--short)" stopOpacity="0.12" />
              <stop offset="100%" stopColor="var(--short)" stopOpacity="0" />
            </radialGradient>
            <filter id="sky-glow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect
            width="760"
            height="400"
            fill="url(#sky-bg)"
            onClick={() => setSelectedIndex(null)}
          />

          {/* Subtle astrolabe grid arcs */}
          <g className="sky-grid" aria-hidden="true">
            <circle cx="380" cy="200" r="140" />
            <circle cx="380" cy="200" r="245" />
            <circle cx="380" cy="200" r="345" />
            <line x1="0" y1="200" x2="760" y2="200" />
            <line x1="380" y1="0" x2="380" y2="400" />
          </g>

          {/* Soft nebula washes */}
          <g className="sky-nebula" aria-hidden="true">
            <ellipse cx="205" cy="235" rx="180" ry="120" fill="url(#sky-nebula-a)" />
            <ellipse cx="420" cy="145" rx="200" ry="110" fill="url(#sky-nebula-b)" />
            <ellipse cx="590" cy="260" rx="170" ry="110" fill="url(#sky-nebula-c)" />
          </g>

          {/* Ambient background dust stars */}
          <g className="sky-dust" aria-hidden="true">
            {AMBIENT_DUST.map(([cx, cy, r], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                className="sky-dust-star"
                style={{ animationDelay: `${(i * 370) % 4500}ms` }}
              />
            ))}
          </g>

          {/* Constellation lines (ghost & lit) */}
          {atlas.constellations.map((c) => {
            const showGhosts =
              c.unlockedCount > 0 ||
              (atlas.completed === 0 && c.id === "spark");
            return (
              <g key={c.id} className={c.complete ? "sky-constellation complete" : "sky-constellation"}>
                {c.lines.map((line, idx) =>
                  line.lit ? (
                    <line
                      key={idx}
                      x1={line.x1}
                      y1={line.y1}
                      x2={line.x2}
                      y2={line.y2}
                      className="sky-edge lit"
                    />
                  ) : showGhosts ? (
                    <line
                      key={idx}
                      x1={line.x1}
                      y1={line.y1}
                      x2={line.x2}
                      y2={line.y2}
                      className="sky-edge ghost"
                    />
                  ) : null
                )}
                {showGhosts
                  ? c.ghostStars.map((g, idx) => (
                      <circle
                        key={`ghost-${idx}`}
                        cx={g.x}
                        cy={g.y}
                        r={3.2}
                        className="sky-ghost-star"
                      />
                    ))
                  : null}
                {c.complete ? (
                  <text
                    x={
                      c.stars.reduce((sum, [x]) => sum + x, 0) / c.stars.length
                    }
                    y={Math.max(...c.stars.map(([, y]) => y)) + 20}
                    textAnchor="middle"
                    className="sky-constellation-label"
                  >
                    {c.name}
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* Lit session stars */}
          {atlas.stars.map((star) => {
            const color = starColor(star);
            const isSelected = selectedIndex === star.index;
            const task = star.session.taskId
              ? taskById.get(star.session.taskId)
              : undefined;
            const space = spaceForSession(star.session);
            const delay = Math.min(star.index * 35, 500);
            const label = [
              star.constellationName,
              `${star.session.minutes} min`,
              task ? task.title : null,
              space ? space.name : null,
              formatStarDate(star.session.completedAt),
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <g
                key={star.session.id}
                transform={`translate(${star.x} ${star.y})`}
                className={isSelected ? "sky-star selected" : "sky-star"}
                style={{ animationDelay: `${delay}ms` }}
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={isSelected}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelectedIndex((current) =>
                    current === star.index ? null : star.index
                  );
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedIndex((current) =>
                      current === star.index ? null : star.index
                    );
                  }
                }}
              >
                <circle r={Math.max(12, star.size * 2.6)} fill="transparent" />
                <circle
                  r={star.size * (isSelected ? 2.5 : 1.9)}
                  fill={color}
                  opacity={isSelected ? 0.34 : 0.18}
                  className="sky-star-halo"
                />
                {isSelected ? (
                  <circle
                    r={star.size + 4.5}
                    fill="none"
                    stroke={color}
                    strokeWidth="1.4"
                    opacity="0.85"
                  />
                ) : null}
                <circle
                  r={star.size}
                  fill={color}
                  filter="url(#sky-glow)"
                />
                <circle r={star.size * 0.42} fill="var(--sky-star-core)" />
              </g>
            );
          })}
        </svg>

        {atlas.completed === 0 ? (
          <div className="sky-empty">
            <div className="sky-empty-card">
              <p className="sky-empty-title">Chart your first star</p>
              <p className="sky-empty-copy">
                Finish one 25-minute focus session to ignite{" "}
                <strong>The Spark</strong>.
              </p>
              <Link href="/" className="sky-cta">
                Start focusing
              </Link>
            </div>
          </div>
        ) : activeStar ? (
          <div className="sky-inspector" role="status" aria-live="polite">
            <div className="sky-inspector-main">
              <span
                className="sky-inspector-dot"
                style={{ background: starColor(activeStar) }}
                aria-hidden="true"
              />
              <div>
                <p className="sky-inspector-title">
                  {activeTask ? activeTask.title : "Focus session"}
                </p>
                <p className="sky-inspector-meta">
                  {activeStar.constellationName} · {activeStar.session.minutes} min
                  {activeSpace ? ` · ${activeSpace.name}` : ""} ·{" "}
                  {formatStarDate(activeStar.session.completedAt)}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="sky-inspector-close"
              onClick={() => setSelectedIndex(null)}
              aria-label="Dismiss star details"
            >
              ×
            </button>
          </div>
        ) : null}
      </div>

      <div className="sky-foot">
        <div className="sky-foot-info">
          {nextMilestone ? (
            <>
              <p className="sky-foot-label">
                Next: <strong>{nextMilestone.name}</strong>{" "}
                <span className="sky-foot-sub">
                  ({nextMilestone.unlockedCount}/{nextMilestone.totalStars} stars)
                </span>
              </p>
              <div
                className="sky-bar"
                role="progressbar"
                aria-valuenow={nextMilestone.unlockedCount}
                aria-valuemin={0}
                aria-valuemax={nextMilestone.totalStars}
                aria-label={`${nextMilestone.name} progress`}
              >
                <span style={{ width: `${progressPct}%` }} />
              </div>
            </>
          ) : (
            <p className="sky-foot-label">
              All {CONSTELLATIONS.length} constellations complete ·{" "}
              <strong>{plural(atlas.deepFieldCount, "deep-field star")}</strong>{" "}
              charted beyond
            </p>
          )}
        </div>
        <p className="sky-hint">
          {atlas.completed === 0
            ? "Unmapped sky ready for your first session"
            : nextMilestone
              ? `${plural(atlas.starsToNext, "more session")} to complete ${nextMilestone.name} · Click any star to inspect`
              : "Click any star to inspect your focus history"}
        </p>
      </div>
    </section>
  );
}
