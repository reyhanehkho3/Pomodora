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
  day?: number;
};

type Range = "week" | "month" | "year";

type RangeChart = {
  buckets: DayBucket[];
  max: number;
};

type MonthChart = RangeChart & {
  leading: number;
  trailing: number;
  label: string;
};

const RANGES: { id: Range; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "year", label: "This year" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const AXIS_MAXES = [
  10, 20, 30, 40, 50, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720, 900,
  1200, 1800, 2400,
];

function monthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function niceMax(value: number): number {
  if (value <= 0) return 0;
  for (const candidate of AXIS_MAXES) {
    if (value <= candidate) return candidate;
  }
  return Math.ceil(value / 600) * 600;
}

function formatAxis(minutes: number): string {
  if (minutes <= 0) return "0";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

function heatLevel(minutes: number, max: number): number {
  if (minutes <= 0 || max <= 0) return 0;
  const ratio = minutes / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

function tooltipAlign(index: number, length: number): string {
  if (index <= 1) return "align-left";
  if (index >= length - 2) return "align-right";
  return "";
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

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="chart-empty">
      <p>
        {message} <Link href="/">Start a timer</Link>
      </p>
    </div>
  );
}

function BarChart({ buckets, max }: { buckets: DayBucket[]; max: number }) {
  const axisMax = niceMax(max);
  const mid = axisMax / 2;

  return (
    <div className="bar-chart" role="group" aria-label="Focused time bar chart">
      <div className="bar-y-axis" aria-hidden="true">
        <span>{formatAxis(axisMax)}</span>
        <span>{formatAxis(mid)}</span>
        <span>0</span>
      </div>
      <div className="bar-main">
        <div className="bar-plot">
          <div className="bar-gridlines" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="bar-columns">
            {buckets.map((day, index) => {
              const pct = axisMax > 0 ? (day.minutes / axisMax) * 100 : 0;
              const align = tooltipAlign(index, buckets.length);
              return (
                <div
                  key={day.key}
                  className={day.isCurrent ? "bar-col is-current" : "bar-col"}
                  tabIndex={0}
                  aria-label={`${day.fullLabel}: ${formatDuration(day.minutes)} focused, ${plural(day.sessions, "session")}`}
                >
                  <div
                    className={
                      day.minutes > 0 ? "bar-fill has-value" : "bar-fill"
                    }
                    style={{ height: `${Math.min(100, pct)}%` }}
                  />
                  <span
                    className={`chart-tip${align ? ` ${align}` : ""}`}
                    role="tooltip"
                    aria-hidden="true"
                  >
                    <strong>{day.fullLabel}</strong>
                    <span>{formatDuration(day.minutes)} focused</span>
                    <span>{plural(day.sessions, "session")}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="bar-x-axis" aria-hidden="true">
          {buckets.map((day) => (
            <span
              key={day.key}
              className={
                day.isCurrent ? "bar-x-label is-current" : "bar-x-label"
              }
            >
              {day.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function MonthHeatmap({ chart }: { chart: MonthChart }) {
  const { buckets, max, leading, trailing, label } = chart;

  return (
    <div className="heatmap-wrap">
      <p className="heatmap-caption">{label}</p>
      <div className="heatmap" role="group" aria-label={`Daily activity for ${label}`}>
        <div className="heatmap-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="heatmap-grid">
          {Array.from({ length: leading }).map((_, index) => (
            <span
              key={`leading-${index}`}
              className="heatmap-blank"
              aria-hidden="true"
            />
          ))}
          {buckets.map((day, index) => {
            const column = (leading + index) % 7;
            const align = tooltipAlign(column, 7);
            const level = heatLevel(day.minutes, max);
            return (
              <div
                key={day.key}
                className={`heatmap-cell level-${level}${day.isCurrent ? " is-current" : ""}`}
                tabIndex={0}
                aria-label={`${day.fullLabel}: ${formatDuration(day.minutes)} focused, ${plural(day.sessions, "session")}`}
              >
                <span className="heatmap-day" aria-hidden="true">
                  {day.day}
                </span>
                <span
                  className={`chart-tip${align ? ` ${align}` : ""}`}
                  role="tooltip"
                  aria-hidden="true"
                >
                  <strong>{day.fullLabel}</strong>
                  <span>{formatDuration(day.minutes)} focused</span>
                  <span>{plural(day.sessions, "session")}</span>
                </span>
              </div>
            );
          })}
          {Array.from({ length: trailing }).map((_, index) => (
            <span
              key={`trailing-${index}`}
              className="heatmap-blank"
              aria-hidden="true"
            />
          ))}
        </div>
      </div>
      {max === 0 ? (
        <p className="chart-empty-note">
          No focus time yet this month. <Link href="/">Start a timer</Link>
        </p>
      ) : null}
    </div>
  );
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

    const today = startOfDay(new Date());
    const todayKey = dayKey(today.getTime());
    const byDay = new Map<string, { sessions: number; minutes: number }>();
    const byMonth = new Map<string, { sessions: number; minutes: number }>();
    let totalMinutes = 0;
    let todaySessions = 0;
    let todayMinutes = 0;

    for (const s of sessions) {
      const date = new Date(s.completedAt);
      const key = dayKey(date.getTime());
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

    const weekStart = new Date(today);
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

    const year = today.getFullYear();
    const monthIndex = today.getMonth();
    const firstOfMonth = new Date(year, monthIndex, 1);
    const leading = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const month: DayBucket[] = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(year, monthIndex, day);
      const key = dayKey(d.getTime());
      const bucket = byDay.get(key);
      month.push({
        key,
        day,
        label: String(day),
        fullLabel: d.toLocaleDateString(undefined, {
          weekday: "short",
          month: "long",
          day: "numeric",
        }),
        sessions: bucket?.sessions ?? 0,
        minutes: bucket?.minutes ?? 0,
        isCurrent: key === todayKey,
      });
    }
    const trailing = (7 - ((leading + daysInMonth) % 7)) % 7;

    const yearBuckets: DayBucket[] = [];
    for (let m = 0; m < 12; m += 1) {
      const d = new Date(year, m, 1);
      const key = monthKey(year, m);
      const bucket = byMonth.get(key);
      yearBuckets.push({
        key,
        label: d.toLocaleDateString(undefined, { month: "short" }),
        fullLabel: d.toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        }),
        sessions: bucket?.sessions ?? 0,
        minutes: bucket?.minutes ?? 0,
        isCurrent: m === monthIndex,
      });
    }

    const makeChart = (buckets: DayBucket[]): RangeChart => ({
      buckets,
      max: Math.max(0, ...buckets.map((d) => d.minutes)),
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
        month: {
          ...makeChart(month),
          leading,
          trailing,
          label: firstOfMonth.toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          }),
        },
        year: makeChart(yearBuckets),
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

        <div className="chart-body" key={range}>
          {range === "week" ? (
            chart.max > 0 ? (
              <BarChart
                buckets={summary.charts.week.buckets}
                max={summary.charts.week.max}
              />
            ) : (
              <ChartEmpty message="No focus time yet this week." />
            )
          ) : null}

          {range === "month" ? (
            <MonthHeatmap chart={summary.charts.month} />
          ) : null}

          {range === "year" ? (
            chart.max > 0 ? (
              <BarChart
                buckets={summary.charts.year.buckets}
                max={summary.charts.year.max}
              />
            ) : (
              <ChartEmpty message="No focus time yet this year." />
            )
          ) : null}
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
