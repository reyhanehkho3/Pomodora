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
import {
  fetchRemoteTasks,
  loadTasks,
  moveRemoteTask,
  setLocalTaskCompleted,
  setLocalTaskSpace,
  TASKS_EVENT,
  updateRemoteTask,
  type Task,
} from "@/lib/tasks";
import {
  fetchRemoteSpaces,
  loadSpaces,
  SPACES_EVENT,
  type Space,
} from "@/lib/spaces";
import { useAuth } from "./AuthContext";
import FocusConstellation from "./FocusConstellation";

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

function tooltipAlign(index: number, length: number): string {
  const edge = length >= 20 ? 9 : 2;
  if (index < edge) return "align-left";
  if (index >= length - edge) return "align-right";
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

function formatWeekRange(start: Date): string {
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const sameYear = start.getFullYear() === end.getFullYear();
  const startText = start.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" as const }),
  });
  const endText = end.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${startText} – ${endText}`;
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

function BarChart({
  buckets,
  max,
  dense = false,
}: {
  buckets: DayBucket[];
  max: number;
  dense?: boolean;
}) {
  const axisMax = niceMax(max);
  const mid = axisMax / 2;

  return (
    <div
      className={dense ? "bar-chart dense" : "bar-chart"}
      role="group"
      aria-label="Focused time bar chart"
    >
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

export default function ProgressView() {
  const { ready, user } = useAuth();
  const [sessions, setSessions] = useState<FocusSession[] | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [range, setRange] = useState<Range>("week");
  const [periodOffset, setPeriodOffset] = useState(0);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [taskError, setTaskError] = useState("");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setSessions(null);
    setTasks([]);
    setSpaces([]);
    setLoadError(false);

    const update = () => {
      if (user) {
        Promise.all([
          fetchRemoteSessions(),
          fetchRemoteTasks(),
          fetchRemoteSpaces(),
        ])
          .then(([sessionList, taskList, spaceList]) => {
            if (!cancelled) {
              setSessions(sessionList);
              setTasks(taskList);
              setSpaces(spaceList);
            }
          })
          .catch(() => {
            if (!cancelled) {
              setLoadError(true);
              setSessions([]);
              setTasks([]);
              setSpaces([]);
            }
          });
      } else {
        setSessions(loadSessions());
        setTasks(loadTasks());
        setSpaces(loadSpaces());
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === "pomodoro.sessions.v1" ||
        event.key === "pomodoro.tasks.v1" ||
        event.key === "pomodoro.spaces.v1"
      ) {
        update();
      }
    };

    update();
    window.addEventListener(SESSIONS_EVENT, update);
    window.addEventListener(TASKS_EVENT, update);
    window.addEventListener(SPACES_EVENT, update);
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener(SESSIONS_EVENT, update);
      window.removeEventListener(TASKS_EVENT, update);
      window.removeEventListener(SPACES_EVENT, update);
      window.removeEventListener("storage", onStorage);
    };
  }, [ready, user, reloadKey]);

  const summary = useMemo(() => {
    if (sessions === null) return null;

    const today = startOfDay(new Date());
    const todayKey = dayKey(today.getTime());
    const byDay = new Map<string, { sessions: number; minutes: number }>();
    const byMonth = new Map<string, { sessions: number; minutes: number }>();
    const completedDayKeys = new Set<string>();
    let totalCount = 0;
    let totalMinutes = 0;
    let todaySessions = 0;
    let todayMinutes = 0;

    for (const s of sessions) {
      const isComplete = s.completed !== false;
      const date = new Date(s.completedAt);
      const key = dayKey(date.getTime());
      const bucket = byDay.get(key) ?? { sessions: 0, minutes: 0 };
      if (isComplete) {
        bucket.sessions += 1;
        completedDayKeys.add(key);
        totalCount += 1;
      }
      bucket.minutes += s.minutes;
      byDay.set(key, bucket);

      const mKey = monthKey(date.getFullYear(), date.getMonth());
      const mBucket = byMonth.get(mKey) ?? { sessions: 0, minutes: 0 };
      if (isComplete) {
        mBucket.sessions += 1;
      }
      mBucket.minutes += s.minutes;
      byMonth.set(mKey, mBucket);

      totalMinutes += s.minutes;
      if (key === todayKey) {
        if (isComplete) todaySessions += 1;
        todayMinutes += s.minutes;
      }
    }

    const weekStart = new Date(today);
    const mondayOffset = (weekStart.getDay() + 6) % 7;
    weekStart.setDate(weekStart.getDate() - mondayOffset + periodOffset * 7);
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
          year: "numeric",
        }),
        sessions: bucket?.sessions ?? 0,
        minutes: bucket?.minutes ?? 0,
        isCurrent: key === todayKey,
      });
    }

    const monthAnchor = new Date(
      today.getFullYear(),
      today.getMonth() + periodOffset,
      1
    );
    const year = monthAnchor.getFullYear();
    const monthIndex = monthAnchor.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const month: DayBucket[] = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(year, monthIndex, day);
      const key = dayKey(d.getTime());
      const bucket = byDay.get(key);
      month.push({
        key,
        label: String(day),
        fullLabel: d.toLocaleDateString(undefined, {
          weekday: "short",
          month: "long",
          day: "numeric",
          year: "numeric",
        }),
        sessions: bucket?.sessions ?? 0,
        minutes: bucket?.minutes ?? 0,
        isCurrent: key === todayKey,
      });
    }

    const anchorYear = today.getFullYear() + periodOffset;
    const yearBuckets: DayBucket[] = [];
    for (let m = 0; m < 12; m += 1) {
      const d = new Date(anchorYear, m, 1);
      const key = monthKey(anchorYear, m);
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
        isCurrent: anchorYear === today.getFullYear() && m === today.getMonth(),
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
      totalCount,
      totalMinutes,
      todaySessions,
      todayMinutes,
      streak: computeStreak(completedDayKeys),
      charts: {
        week: makeChart(week),
        month: makeChart(month),
        year: makeChart(yearBuckets),
      },
      periodLabels: {
        week: formatWeekRange(weekStart),
        month: monthAnchor.toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        }),
        year: String(anchorYear),
      },
      recent,
    };
  }, [sessions, periodOffset]);

  const taskById = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks]
  );

  const sessionsByTask = useMemo(() => {
    const map = new Map<string, FocusSession[]>();
    for (const session of sessions ?? []) {
      if (!session.taskId) continue;
      const list = map.get(session.taskId) ?? [];
      list.push(session);
      map.set(session.taskId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.completedAt - a.completedAt);
    }
    return map;
  }, [sessions]);

  const spaceById = useMemo(
    () => new Map(spaces.map((space) => [space.id, space])),
    [spaces]
  );

  function spaceForTask(task: Task): Space | null {
    return task.spaceId ? spaceById.get(task.spaceId) ?? null : null;
  }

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

  if (summary === null) {
    return <p className="loading">Loading…</p>;
  }

  const chart = summary.charts[range];

  function shiftPeriod(direction: -1 | 1) {
    setPeriodOffset((offset) => Math.min(0, offset + direction));
  }

  async function handleMoveTask(task: Task, spaceId: string) {
    if (busyTaskId || !spaceId || spaceId === task.spaceId) return;
    setTaskError("");
    setBusyTaskId(task.id);
    setTasks((current) =>
      current.map((item) =>
        item.id === task.id ? { ...item, spaceId } : item
      )
    );
    try {
      if (user) {
        await moveRemoteTask(task.id, spaceId);
      } else {
        setLocalTaskSpace(task.id, spaceId);
      }
    } catch {
      setTasks((current) =>
        current.map((item) =>
          item.id === task.id ? { ...item, spaceId: task.spaceId } : item
        )
      );
      setTaskError("Could not move that task. Please try again.");
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleToggleTask(task: Task) {
    if (busyTaskId) return;
    const nextCompleted = !task.completed;
    setTaskError("");
    setBusyTaskId(task.id);
    setTasks((current) =>
      current.map((item) =>
        item.id === task.id ? { ...item, completed: nextCompleted } : item
      )
    );
    try {
      if (user) {
        await updateRemoteTask(task.id, nextCompleted);
      } else {
        setLocalTaskCompleted(task.id, nextCompleted);
      }
    } catch {
      setTasks((current) =>
        current.map((item) =>
          item.id === task.id ? { ...item, completed: task.completed } : item
        )
      );
      setTaskError("Could not update that task. Please try again.");
    } finally {
      setBusyTaskId(null);
    }
  }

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

      <FocusConstellation
        sessions={sessions ?? []}
        tasks={tasks}
        spaces={spaces}
      />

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
                onClick={() => {
                  setRange(r.id);
                  setPeriodOffset(0);
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="period-nav">
          <button
            type="button"
            className="period-btn"
            onClick={() => shiftPeriod(-1)}
            aria-label={`Previous ${range}`}
            title={`Previous ${range}`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <span className="period-label" aria-live="polite">
            {summary.periodLabels[range]}
          </span>
          <button
            type="button"
            className="period-btn"
            onClick={() => shiftPeriod(1)}
            disabled={periodOffset === 0}
            aria-label={`Next ${range}`}
            title={`Next ${range}`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
          {periodOffset !== 0 ? (
            <button
              type="button"
              className="period-current"
              onClick={() => setPeriodOffset(0)}
            >
              This {range}
            </button>
          ) : null}
        </div>

        <div className="chart-body" key={`${range}-${periodOffset}`}>
          {range === "week" ? (
            chart.max > 0 ? (
              <BarChart
                buckets={summary.charts.week.buckets}
                max={summary.charts.week.max}
              />
            ) : (
              <ChartEmpty
                message={`No focus time recorded for ${summary.periodLabels.week}.`}
              />
            )
          ) : null}

          {range === "month" ? (
            chart.max > 0 ? (
              <BarChart
                buckets={summary.charts.month.buckets}
                max={summary.charts.month.max}
                dense
              />
            ) : (
              <ChartEmpty
                message={`No focus time recorded for ${summary.periodLabels.month}.`}
              />
            )
          ) : null}

          {range === "year" ? (
            chart.max > 0 ? (
              <BarChart
                buckets={summary.charts.year.buckets}
                max={summary.charts.year.max}
              />
            ) : (
              <ChartEmpty
                message={`No focus time recorded for ${summary.periodLabels.year}.`}
              />
            )
          ) : null}
        </div>
      </div>

      <div className="card">
        <div className="task-head">
          <h2>Tasks</h2>
          {tasks.length > 0 ? (
            <span className="task-count">
              {plural(tasks.filter((task) => !task.completed).length, "open task")}
            </span>
          ) : null}
        </div>
        {taskError ? (
          <p className="profile-msg error task-error" role="alert">
            {taskError}
          </p>
        ) : null}
        {tasks.length === 0 ? (
          <p className="recent-empty">
            No tasks yet. <Link href="/">Add a task</Link> on the timer page.
          </p>
        ) : (
          <ul className="progress-task-list">
            {tasks.map((task) => {
              const taskSessions = sessionsByTask.get(task.id) ?? [];
              const completedCount = taskSessions.filter(
                (session) => session.completed !== false
              ).length;
              const totalMinutes = taskSessions.reduce(
                (sum, session) => sum + session.minutes,
                0
              );
              const expanded = expandedTaskId === task.id;
              const space = spaceForTask(task);
              return (
                <li
                  key={task.id}
                  className={
                    task.completed ? "progress-task done" : "progress-task"
                  }
                >
                  <div className="progress-task-row">
                    <label className="task-check">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => void handleToggleTask(task)}
                        disabled={busyTaskId === task.id}
                      />
                      <span className="task-title">{task.title}</span>
                    </label>
                    {space ? (
                      <span
                        className="space-badge"
                        data-space-color={space.color}
                        title={`Space: ${space.name}`}
                      >
                        <span className="space-dot" aria-hidden="true" />
                        <span className="space-badge-name">{space.name}</span>
                      </span>
                    ) : (
                      <span className="space-badge muted">No space</span>
                    )}
                    <span className="progress-task-summary">
                      {plural(completedCount, "pomodoro")} ·{" "}
                      {formatDuration(totalMinutes)}
                    </span>
                    <button
                      type="button"
                      className="task-details-btn"
                      onClick={() =>
                        setExpandedTaskId(expanded ? null : task.id)
                      }
                      aria-expanded={expanded}
                      aria-controls={`task-detail-${task.id}`}
                    >
                      {expanded ? "Hide" : "Details"}
                    </button>
                  </div>
                  {expanded ? (
                    <div className="task-detail" id={`task-detail-${task.id}`}>
                      {taskSessions.length > 0 ? (
                        <ul className="task-session-list">
                          {taskSessions.map((session) => {
                            const space = spaceForSession(session);
                            return (
                              <li key={session.id}>
                                <span className="task-session-when">
                                  {formatSessionTime(session.completedAt)}
                                </span>
                                {space ? (
                                  <span
                                    className="space-badge"
                                    data-space-color={space.color}
                                  >
                                    <span
                                      className="space-dot"
                                      aria-hidden="true"
                                    />
                                    <span className="space-badge-name">
                                      {space.name}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="space-badge muted">
                                    No space
                                  </span>
                                )}
                                <span className="task-session-min">
                                  {session.completed === false ? (
                                    <span className="partial-badge">Partial</span>
                                  ) : null}
                                  {session.minutes} min
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="task-detail-empty">
                          No pomodoros for this task yet. Select it on the timer
                          and start focusing.
                        </p>
                      )}
                      {spaces.length > 0 ? (
                        <label className="task-move">
                          <span>Move to space</span>
                          <select
                            value={task.spaceId ?? ""}
                            onChange={(event) =>
                              void handleMoveTask(task, event.target.value)
                            }
                            disabled={busyTaskId === task.id}
                          >
                            {!task.spaceId ? (
                              <option value="" disabled>
                                Unassigned
                              </option>
                            ) : null}
                            {spaces.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="card">
        <h2>Recent sessions</h2>
        {summary.recent.length > 0 ? (
          <ul className="recent">
            {summary.recent.map((s) => {
              const task = s.taskId ? taskById.get(s.taskId) : undefined;
              const space = spaceForSession(s);
              return (
                <li key={s.id}>
                  <div className="recent-main">
                    <div className="recent-title-line">
                      <span
                        className={task ? "recent-task" : "recent-task muted"}
                      >
                        {task ? task.title : "No task"}
                      </span>
                      {space ? (
                        <span
                          className="space-badge"
                          data-space-color={space.color}
                        >
                          <span className="space-dot" aria-hidden="true" />
                          <span className="space-badge-name">{space.name}</span>
                        </span>
                      ) : (
                        <span className="space-badge muted">No space</span>
                      )}
                    </div>
                    <span className="recent-when">
                      {formatSessionTime(s.completedAt)}
                    </span>
                  </div>
                  <span className="recent-min">
                    {s.completed === false ? (
                      <span className="partial-badge">Partial</span>
                    ) : null}
                    {s.minutes} min
                  </span>
                </li>
              );
            })}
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
