"use client";

import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchRemoteSessions, loadSessions, SESSIONS_EVENT, type FocusSession } from "@/lib/sessions";
import { dayKey, formatDuration, plural } from "@/lib/format";
import { useAuth } from "./AuthContext";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/**
 * Tide streak: each focus day is a pearl that grows with the time you gave.
 * Pearls on consecutive days are strung together, so a streak reads as one
 * unbroken thread across the month.
 */
export default function StreakCalendar() {
  const { ready, user } = useAuth();
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seenDays = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    const update = () => {
      if (!user) {
        setSessions(loadSessions());
        return;
      }
      fetchRemoteSessions()
        .then((list) => live && setSessions(list))
        .catch(() => {});
    };
    update();
    window.addEventListener(SESSIONS_EVENT, update);
    return () => {
      live = false;
      window.removeEventListener(SESSIONS_EVENT, update);
    };
  }, [ready, user]);

  const data = useMemo(() => {
    const minutesByDay = new Map<string, number>();
    for (const s of sessions) {
      if (s.completed === false) continue;
      const k = dayKey(s.completedAt);
      minutesByDay.set(k, (minutesByDay.get(k) ?? 0) + s.minutes);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const lead = (monthStart.getDay() + 6) % 7;

    // Current streak: count back from today, or from yesterday if today is still empty.
    let cursor = new Date(today);
    if (!minutesByDay.has(dayKey(cursor.getTime()))) cursor = addDays(cursor, -1);
    let streak = 0;
    while (minutesByDay.has(dayKey(cursor.getTime()))) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }

    // Longest streak across all recorded days.
    const keys = [...minutesByDay.keys()].sort();
    let longest = 0;
    let run = 0;
    let prev: Date | null = null;
    for (const k of keys) {
      const [y, m, d] = k.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      run = prev && dayKey(addDays(prev, 1).getTime()) === k ? run + 1 : 1;
      longest = Math.max(longest, run);
      prev = date;
    }

    const activeThisMonth = Array.from({ length: daysInMonth }, (_, i) =>
      minutesByDay.has(dayKey(addDays(monthStart, i).getTime()))
    ).filter(Boolean).length;

    return {
      today,
      monthStart,
      daysInMonth,
      lead,
      minutesByDay,
      streak,
      longest,
      activeThisMonth,
    };
  }, [sessions]);

  // When a session finishes, the new day drops in. The first load is skipped,
  // so existing streaks don't all animate on page open.
  useEffect(() => {
    const now = new Set(data.minutesByDay.keys());
    const before = seenDays.current;
    seenDays.current = now;
    if (!before || before.size === 0) return;
    const added = [...now].filter((k) => !before.has(k));
    if (added.length === 0) return;
    setFresh(new Set(added));
    const timer = window.setTimeout(() => setFresh(new Set()), 1400);
    return () => window.clearTimeout(timer);
  }, [data]);

  const monthName = data.monthStart.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const cells: Array<{ key: string; day: number | null }> = [];
  for (let i = 0; i < data.lead; i += 1) cells.push({ key: `pad-${i}`, day: null });
  for (let d = 1; d <= data.daysInMonth; d += 1) cells.push({ key: `d-${d}`, day: d });

  return (
    <aside className="card streak" aria-labelledby="streak-title">
      <div className="streak-head">
        <div>
          <h2 id="streak-title">Tide streak</h2>
          <p className="streak-sub">{monthName}</p>
        </div>
        <div className="streak-count" aria-live="polite">
          <span className="streak-num">{data.streak}</span>
          <span className="streak-unit">{data.streak === 1 ? "day" : "days"}</span>
        </div>
      </div>

      <p className="streak-note">
        {data.streak > 0
          ? `Keep the thread going. Focus today to add pearl ${data.streak + 1}.`
          : "Finish a session today to start your first thread."}
      </p>

      <div className="streak-grid" role="grid" aria-label={`Focus days in ${monthName}`}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="streak-wd" aria-hidden="true">
            {w}
          </span>
        ))}
        {cells.map((cell) => {
          if (cell.day === null) return <span key={cell.key} className="streak-pad" aria-hidden="true" />;
          const date = addDays(data.monthStart, cell.day - 1);
          const k = dayKey(date.getTime());
          const minutes = data.minutesByDay.get(k) ?? 0;
          const isToday = date.getTime() === data.today.getTime();
          const isFuture = date > data.today;
          const prevActive = data.minutesByDay.has(dayKey(addDays(date, -1).getTime()));
          const size = minutes ? Math.min(1, 0.45 + minutes / 150) : 0;
          const label = `${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}: ${
            minutes ? `${formatDuration(minutes)} focused` : "no focus"
          }`;
          return (
            <span
              key={cell.key}
              className={[
                "streak-day",
                minutes ? "active" : "",
                isToday ? "today" : "",
                isFuture ? "future" : "",
                minutes && prevActive ? "linked" : "",
                fresh.has(k) ? "fresh" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              role="gridcell"
              aria-label={label}
              title={label}
              tabIndex={minutes ? 0 : -1}
            >
              <span className="streak-num-day" aria-hidden="true">{cell.day}</span>
              {minutes ? (
                <span className={fresh.has(k) ? "streak-pearl fresh" : "streak-pearl"} style={{ "--pearl-scale": size } as React.CSSProperties} aria-hidden="true" />
              ) : null}
            </span>
          );
        })}
      </div>

      <div className="streak-foot">
        <span>
          <strong>{data.longest}</strong> best {data.longest === 1 ? "day" : "days"}
        </span>
        <span>
          {plural(data.activeThisMonth, "day")} this month
        </span>
      </div>
    </aside>
  );
}
