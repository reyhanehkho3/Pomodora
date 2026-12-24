"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  fetchRemoteSessions,
  loadSessions,
  SESSIONS_EVENT,
  type FocusSession,
} from "@/lib/sessions";
import { dayKey, formatDuration, plural } from "@/lib/format";
import { useAuth } from "./AuthContext";

type DayBucket = {
  key: string;
  label: string;
  fullLabel: string;
  sessions: number;
  minutes: number;
  isCurrent: boolean;
};

type Range = "week" | "month" | "year";

type RangeChart = {
  buckets: DayBucket[];
  max: number;
};

const RANGES: { id: Range; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "year", label: "This year" },
];

function monthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function computeStreak(dayKeys: Set<string>): number {
  const cursor = startOfDay(new Date());
  if (!dayKeys.has(dayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (dayKeys.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function formatSessionTime(ms: number): string {
  const d = new Date(ms);
  const date = d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${date} · ${time}`;
}

export default function ProgressView() {
  const { ready, user } = useAuth();
  const [sessions, setSessions] = useState<FocusSession[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [range, setRange] = useState<Range>("week");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setSessions(null);
    setLoadError(false);

    const update = () => {
      if (user) {
        fetchRemoteSessions()
          .then((list) => {
            if (!cancelled) setSessions(list);
          })
          .catch(() => {
            if (!cancelled) {
              setLoadError(true);
              setSessions([]);
            }
          });
      } else {
        setSessions(loadSessions());
      }
    };

    update();
    window.addEventListener(SESSIONS_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      cancelled = true;
      window.removeEventListener(SESSIONS_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, [ready, user, reloadKey]);

  const summary = useMemo(() => {
    if (sessions === null) return null;

    const todayKey = dayKey(Date.now());
    const byDay = new Map<string, { sessions: number; minutes: number }>();
    const byMonth = new Map<string, { sessions: number; minutes: number }>();
    let totalMinutes = 0;
    let todaySessions = 0;
    let todayMinutes = 0;

    for (const s of sessions) {
      const date = new Date(s.completedAt);
      const key = dayKey(s.completedAt);
      const bucket = byDay.get(key) ?? { sessions: 0, minutes: 0 };
      bucket.sessions += 1;
      bucket.minutes += s.minutes;
      byDay.set(key, bucket);

      const mKey = monthKey(date.getFullYear(), date.getMonth());
      const mBucket = byMonth.get(mKey) ?? { sessions: 0, minutes: 0 };
      mBucket.sessions += 1;
      mBucket.minutes += s.minutes;
      byMonth.set(mKey, mBucket);

      totalMinutes += s.minutes;
      if (key === todayKey) {
        todaySessions += 1;
        todayMinutes += s.minutes;
      }
    }

    const base = startOfDay(new Date());

    const weekStart = new Date(base);
    const mondayOffset = (weekStart.getDay() + 6) % 7;
    weekStart.setDate(weekStart.getDate() - mondayOffset);
    const week: DayBucket[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      const key = dayKey(d.getTime());
      const bucket = byDay.get(key);
      week.push({
        key,
        label: d.toLocaleDateString(undefined, { weekday: "short" }),
        fullLabel: d.toLocaleDateString(undefined, {
          weekday: "long",
          month: "short",
          day: "numeric",
        }),
        sessions: bucket?.sessions ?? 0,
        minutes: bucket?.minutes ?? 0,
        isCurrent: key === todayKey,
      });
    }

    const daysInMonth = new Date(
      base.getFullYear(),
      base.getMonth() + 1,
      0
    ).getDate();
    const month: DayBucket[] = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(base.getFullYear(), base.getMonth(), day);
      const key = dayKey(d.getTime());
      const bucket = byDay.get(key);
      month.push({
        key,
        label: key === todayKey ? "Today" : String(day),
        fullLabel: d.toLocaleDateString(undefined, {
          month: "long",
          day: "numeric",
        }),
        sessions: bucket?.sessions ?? 0,
        minutes: bucket?.minutes ?? 0,
        isCurrent: key === todayKey,
      });
    }

    const year: DayBucket[] = [];
    for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
      const d = new Date(base.getFullYear(), monthIndex, 1);
      const key = monthKey(base.getFullYear(), monthIndex);
      const bucket = byMonth.get(key);
      year.push({
        key,
        label: d.toLocaleDateString(undefined, { month: "short" }),
        fullLabel: d.toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        }),
        sessions: bucket?.sessions ?? 0,
        minutes: bucket?.minutes ?? 0,
        isCurrent: monthIndex === base.getMonth(),
      });
    }

    const makeChart = (buckets: DayBucket[]): RangeChart => ({
      buckets,
      max: Math.max(...buckets.map((d) => d.minutes), 0),
    });

    const recent = [...sessions]
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, 12);

    return {
      totalCount: sessions.length,
      totalMinutes,
      todaySessions,
      todayMinutes,
      streak: computeStreak(new Set(byDay.keys())),
      charts: {
        week: makeChart(week),
        month: makeChart(month),
        year: makeChart(year),
      },
      recent,
    };
  }, [sessions]);

  if (summary === null) {
    return <p className="loading">Loading…</p>;
  }

  const chart = summary.charts[range];

  const syncNote = user ? (
    <p className="sync-note">
      Signed in as <strong>{user.username}</strong>. Your progress is saved to
      your account.
    </p>
  ) : (
    <p className="sync-note">
      Progress is saved on this device only.{" "}
      <Link href="/login">Sign in</Link> to sync it across devices.
    </p>
  );

  if (loadError) {
    return (
      <div className="progress">
        {syncNote}
        <div className="card empty">
          <h2>Could not load your progress</h2>
          <p>Check your connection and try again.</p>
          <button
            type="button"
            className="btn"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="progress">
      {syncNote}

      <div className="stats">
        <div className="stat">
          <p className="stat-label">Today</p>
          <p className="stat-value">{plural(summary.todaySessions, "session")}</p>
          <p className="stat-sub">{formatDuration(summary.todayMinutes)} focused</p>
        </div>
        <div className="stat">
          <p className="stat-label">All time</p>
          <p className="stat-value">{plural(summary.totalCount, "session")}</p>
          <p className="stat-sub">{formatDuration(summary.totalMinutes)} focused</p>
        </div>
        <div className="stat">
          <p className="stat-label">Streak</p>
          <p className="stat-value">{plural(summary.streak, "day")}</p>
          <p className="stat-sub">in a row with a focus session</p>
        </div>
      </div>

      <div className="card">
        <div className="chart-head">
          <h2>Activity</h2>
          <div className="range-tabs" role="tablist" aria-label="Chart range">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={range === r.id}
                className="range-tab"
                onClick={() => setRange(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <div className={range === "month" ? "week week-grid" : "week"}>
          {chart.buckets.map((day) => {
            const pct =
              chart.max > 0 ? Math.round((day.minutes / chart.max) * 100) : 0;
            return (
              <div
                key={day.key}
                className={day.isCurrent ? "week-row today" : "week-row"}
              >
                <span className="week-day">{day.label}</span>
                <div
                  className="week-bar"
                  role="img"
                  aria-label={`${day.fullLabel}: ${formatDuration(day.minutes)}`}
                >
                  <div className="week-fill" style={{ width: `${pct}%` }} />
                </div>
                <span className="week-value">
                  {day.minutes > 0 ? formatDuration(day.minutes) : "—"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h2>Recent sessions</h2>
        {summary.recent.length > 0 ? (
          <ul className="recent">
            {summary.recent.map((s) => (
              <li key={s.id}>
                <span className="recent-when">{formatSessionTime(s.completedAt)}</span>
                <span className="recent-min">{s.minutes} min</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="recent-empty">
            No focus sessions yet.{" "}
            <Link href="/">Start a timer</Link> and finish one to see it here.
          </p>
        )}
      </div>
    </div>
  );
}
