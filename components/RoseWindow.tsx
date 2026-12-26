"use client";

import { useState } from "react";
import Link from "next/link";
import { plural } from "@/lib/format";
import type { FocusSession } from "@/lib/sessions";
import type { Space } from "@/lib/spaces";
import type { Task } from "@/lib/tasks";

// Rings from the centre out: [pane count, inner radius, outer radius]
const RINGS = [[4, 14, 62], [8, 62, 122], [12, 122, 184]] as const;

function point(r: number, turn: number) {
  const a = turn * Math.PI * 2 - Math.PI / 2;
  return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
}

const PANES = RINGS.flatMap(([count, inner, outer]) =>
  Array.from({ length: count }, (_, i) => {
    const a = i / count;
    const b = (i + 1) / count;
    return `M${point(inner, a)} L${point(outer, a)} A${outer} ${outer} 0 0 1 ${point(outer, b)} L${point(inner, b)} A${inner} ${inner} 0 0 0 ${point(inner, a)}Z`;
  })
);
const SIZE = PANES.length;

export default function RoseWindow({
  sessions,
  tasks,
  spaces,
}: {
  sessions: FocusSession[];
  tasks: Task[];
  spaces: Space[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);

  const done = sessions
    .filter((s) => s.completed !== false)
    .sort((a, b) => a.completedAt - b.completedAt);
  const finished = Math.floor(done.length / SIZE);
  const shown = viewing ?? finished;
  const panes = done.slice(shown * SIZE, (shown + 1) * SIZE);
  const left = SIZE - (done.length % SIZE);

  function spaceOf(s: FocusSession) {
    const id = s.spaceId ?? tasks.find((t) => t.id === s.taskId)?.spaceId;
    return spaces.find((space) => space.id === id);
  }
  const colorOf = (s: FocusSession) => {
    const space = spaceOf(s);
    return space ? `var(--space-${space.color})` : "var(--glass-plain)";
  };

  function describe(s: FocusSession) {
    const task = tasks.find((t) => t.id === s.taskId)?.title ?? "Focus session";
    const date = new Date(s.completedAt).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    return [task, spaceOf(s)?.name, `${s.minutes} min`, date]
      .filter(Boolean)
      .join(", ");
  }
  const picked = panes.find((s) => s.id === selected);

  return (
    <section className="card rose" aria-labelledby="rose-title">
      <h2 id="rose-title">
        {viewing === null ? `Window ${finished + 1}` : `Window ${viewing + 1}, finished`}
      </h2>
      <p className="rose-goal">
        {viewing !== null
          ? "Every pane here is a session you saw through."
          : `${plural(left, "session")} until this window is complete.`}
      </p>

      <svg viewBox="-192 -192 384 384" className="rose-art">
        <circle r="189" className="rose-frame" />
        {PANES.map((d, i) => {
          const s = panes[i];
          if (!s) {
            const next = viewing === null && i === panes.length;
            return <path key={i} d={d} className={next ? "rose-pane next" : "rose-pane"} />;
          }
          return (
            <path
              key={s.id}
              d={d}
              className={s.id === selected ? "rose-pane lit selected" : "rose-pane lit"}
              style={{ fill: colorOf(s) }}
              role="button"
              tabIndex={0}
              aria-label={describe(s)}
              onClick={() => setSelected(s.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelected(s.id);
                }
              }}
            />
          );
        })}
        <circle r="14" className="rose-hub" />
      </svg>

      <p className="rose-detail" aria-live="polite">
        {picked ? (
          describe(picked)
        ) : done.length === 0 ? (
          <Link href="/">Start a timer to fit your first pane</Link>
        ) : (
          "Select a pane to see the work behind it."
        )}
      </p>

      {finished > 0 ? (
        <div className="rose-shelf">
          {Array.from({ length: finished }, (_, w) => (
            <button key={w} type="button" aria-pressed={viewing === w} onClick={() => setViewing(w)}>
              <svg viewBox="-190 -190 380 380" aria-hidden="true">
                {done.slice(w * SIZE, (w + 1) * SIZE).map((s, i) => (
                  <path key={s.id} d={PANES[i]} style={{ fill: colorOf(s) }} />
                ))}
              </svg>
              Window {w + 1}
            </button>
          ))}
          <button type="button" aria-pressed={viewing === null} onClick={() => setViewing(null)}>
            In progress
          </button>
        </div>
      ) : null}
    </section>
  );
}
