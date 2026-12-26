"use client";

import { useEffect, useState } from "react";
import { fetchRemoteSessions, loadSessions, SESSIONS_EVENT, type FocusSession } from "@/lib/sessions";
import { fetchRemoteSpaces, loadSpaces, type Space } from "@/lib/spaces";
import { plural } from "@/lib/format";
import { useAuth } from "./AuthContext";

function Fish({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 60 36" aria-hidden="true">
      <path d="M16 18 2 5v26Z" fill={color} />
      <ellipse cx="34" cy="18" rx="23" ry="15" fill={color} />
      <path d="M28 5q8 13 0 26" stroke="#fff" strokeWidth="5" fill="none" opacity=".6" />
      <circle cx="46" cy="14" r="4" fill="#fff" />
      <circle cx="47" cy="14" r="2" fill="#10233f" />
    </svg>
  );
}

/** growing: 0 to 1 while a focus session runs, otherwise null. */
export default function Reef({ growing = null }: { growing?: number | null }) {
  const { ready, user } = useAuth();
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [spaces, setSpaces] = useState<Space[]>([]);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    const update = () => {
      if (!user) {
        setSessions(loadSessions());
        setSpaces(loadSpaces());
        return;
      }
      Promise.all([fetchRemoteSessions(), fetchRemoteSpaces()])
        .then(([a, b]) => {
          if (live) {
            setSessions(a);
            setSpaces(b);
          }
        })
        .catch(() => {});
    };
    update();
    window.addEventListener(SESSIONS_EVENT, update);
    return () => {
      live = false;
      window.removeEventListener(SESSIONS_EVENT, update);
    };
  }, [ready, user]);

  const done = sessions
    .filter((s) => s.completed !== false)
    .sort((a, b) => a.completedAt - b.completedAt);
  const color = (s: FocusSession) => {
    const space = spaces.find((x) => x.id === s.spaceId);
    return space ? `var(--space-${space.color})` : "#ffc233";
  };
  const first = Math.max(0, done.length - 40);

  return (
    <figure className="reef">
      <div className="reef-water">
        {done.slice(first).map((s, i) => {
          const n = first + i;
          return (
            <span
              key={s.id}
              className="reef-fish"
              style={{
                top: `${8 + ((n * 37) % 68)}%`,
                width: 34 + Math.min(s.minutes, 50) / 2,
                animationDuration: `${18 + ((n * 7) % 17)}s`,
                animationDelay: `-${(n * 11) % 31}s`,
              }}
            >
              <Fish color={color(s)} />
            </span>
          );
        })}
        {growing !== null ? (
          <div className="reef-bubble">
            <div style={{ width: `${30 + growing * 60}%` }}>
              <Fish color="#ff7a59" />
            </div>
          </div>
        ) : null}
        <div className="reef-sand" aria-hidden="true" />
      </div>
      <figcaption>
        {growing !== null
          ? "A new fish is growing. Finish the session to set it free."
          : done.length
            ? `${plural(done.length, "session")} finished. Your reef is alive with your work.`
            : "Your reef is quiet. Finish a session to add your first fish."}
      </figcaption>
    </figure>
  );
}
