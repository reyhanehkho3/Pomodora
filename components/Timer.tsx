"use client";

import { useEffect, useState } from "react";
import { addFocusSession, addRemoteSession } from "@/lib/sessions";
import {
  addLocalTask,
  addRemoteTask,
  fetchRemoteTasks,
  loadTasks,
  setLocalTaskCompleted,
  TASKS_EVENT,
  updateRemoteTask,
  type Task,
} from "@/lib/tasks";
import { formatClock, plural } from "@/lib/format";
import { useAuth } from "./AuthContext";

type Mode = "focus" | "short" | "long";

const DURATIONS: Record<Mode, number> = {
  focus: 25 * 60,
  short: 5 * 60,
  long: 15 * 60,
};

const LABELS: Record<Mode, string> = {
  focus: "Focus",
  short: "Short break",
  long: "Long break",
};

const MODES: Mode[] = ["focus", "short", "long"];
const RING_RADIUS = 116;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const STORAGE_KEY = "pomodoro.timer.v1";
const FOCUS_MINUTES = DURATIONS.focus / 60;

type TimerState = {
  mode: Mode;
  secondsLeft: number;
  running: boolean;
  endAt: number | null;
  cycle: number;
  taskId: string | null;
};

const INITIAL: TimerState = {
  mode: "focus",
  secondsLeft: DURATIONS.focus,
  running: false,
  endAt: null,
  cycle: 0,
  taskId: null,
};

function playBeep() {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Sound is optional.
  }
}

function recordFocus(
  minutes: number,
  loggedIn: boolean,
  taskId: string | null
) {
  if (loggedIn) {
    void addRemoteSession(minutes, taskId).catch(() =>
      addFocusSession(minutes, taskId)
    );
  } else {
    addFocusSession(minutes, taskId);
  }
}

export default function Timer() {
  const [state, setState] = useState<TimerState>(INITIAL);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState("");
  const { ready: authReady, user } = useAuth();
  const loggedIn = Boolean(user);

  // Restore the last timer state from this browser.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<TimerState>;
        const mode: Mode =
          saved.mode === "short" || saved.mode === "long" ? saved.mode : "focus";
        const cycle =
          typeof saved.cycle === "number" &&
          saved.cycle >= 0 &&
          saved.cycle < 4
            ? Math.floor(saved.cycle)
            : 0;
        const taskId = typeof saved.taskId === "string" ? saved.taskId : null;

        if (saved.running && typeof saved.endAt === "number") {
          const left = Math.ceil((saved.endAt - Date.now()) / 1000);
          if (left > 0) {
            setState({
              mode,
              secondsLeft: Math.min(left, DURATIONS[mode]),
              running: true,
              endAt: saved.endAt,
              cycle,
              taskId,
            });
          } else {
            // The timer ended while the tab was closed. Do not count it.
            setState({
              mode,
              secondsLeft: DURATIONS[mode],
              running: false,
              endAt: null,
              cycle,
              taskId,
            });
          }
        } else {
          const left =
            typeof saved.secondsLeft === "number"
              ? Math.min(Math.max(Math.floor(saved.secondsLeft), 0), DURATIONS[mode])
              : DURATIONS[mode];
          setState({
            mode,
            secondsLeft: left,
            running: false,
            endAt: null,
            cycle,
            taskId,
          });
        }
      }
    } catch {
      // Ignore broken storage data and use the default timer.
    }
    setReady(true);
  }, []);

  // Save the timer state so a page refresh does not lose it.
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors.
    }
  }, [state, ready]);

  // Load tasks for the current account or this browser.
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const applyTasks = (list: Task[]) => {
      if (cancelled) return;
      setTasks(list);
      setState((current) =>
        current.taskId && !list.some((task) => task.id === current.taskId)
          ? { ...current, taskId: null }
          : current
      );
    };

    const update = () => {
      if (user) {
        fetchRemoteTasks()
          .then(applyTasks)
          .catch(() => {
            if (!cancelled) setTasks([]);
          });
      } else {
        applyTasks(loadTasks());
      }
    };

    update();
    window.addEventListener(TASKS_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      cancelled = true;
      window.removeEventListener(TASKS_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, [authReady, user]);

  // Count down while the timer runs.
  useEffect(() => {
    if (!state.running || state.endAt === null) return;
    const endAt = state.endAt;
    let finished = false;

    const tick = () => {
      if (finished) return;
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      if (left > 0) {
        setState((s) =>
          s.running && s.secondsLeft !== left ? { ...s, secondsLeft: left } : s
        );
        return;
      }

      finished = true;
      playBeep();

      if (state.mode === "focus") {
        recordFocus(FOCUS_MINUTES, loggedIn, state.taskId);
        const nextCycle = state.cycle + 1;
        if (nextCycle >= 4) {
          setState({
            mode: "long",
            secondsLeft: DURATIONS.long,
            running: false,
            endAt: null,
            cycle: 0,
            taskId: state.taskId,
          });
          setMessage("Focus session done. Take a long break.");
        } else {
          setState({
            mode: "short",
            secondsLeft: DURATIONS.short,
            running: false,
            endAt: null,
            cycle: nextCycle,
            taskId: state.taskId,
          });
          setMessage("Focus session done. Take a short break.");
        }
      } else {
        setState({
          mode: "focus",
          secondsLeft: DURATIONS.focus,
          running: false,
          endAt: null,
          cycle: state.cycle,
          taskId: state.taskId,
        });
        setMessage("Break is over. Ready for the next focus session.");
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [state.running, state.endAt, state.mode, state.cycle, state.taskId, loggedIn]);

  // Show the time in the browser tab while the timer runs.
  useEffect(() => {
    document.title = state.running
      ? `${formatClock(state.secondsLeft)} · ${LABELS[state.mode]} — Pomodora`
      : "Pomodora";
    return () => {
      document.title = "Pomodora";
    };
  }, [state.running, state.secondsLeft, state.mode]);

  const duration = DURATIONS[state.mode];
  const progress = Math.min(1, Math.max(0, (duration - state.secondsLeft) / duration));
  const atStart = state.secondsLeft === duration && !state.running;
  const canSwitchMode = atStart;
  const canChangeTask = atStart && state.mode === "focus";

  function toggle() {
    setMessage("");
    setState((s) => {
      if (s.running) {
        const left = s.endAt
          ? Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000))
          : s.secondsLeft;
        return { ...s, running: false, endAt: null, secondsLeft: left };
      }
      const left = s.secondsLeft > 0 ? s.secondsLeft : DURATIONS[s.mode];
      return { ...s, running: true, endAt: Date.now() + left * 1000 };
    });
  }

  function reset() {
    setMessage("");
    setState((s) => ({
      ...s,
      running: false,
      endAt: null,
      secondsLeft: DURATIONS[s.mode],
    }));
  }

  function stopAndSave() {
    const elapsedSeconds =
      state.running && state.endAt !== null
        ? Math.max(
            0,
            duration - Math.ceil((state.endAt - Date.now()) / 1000)
          )
        : duration - state.secondsLeft;
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    if (elapsedSeconds > 0) {
      recordFocus(minutes, loggedIn, state.taskId);
      setMessage(`Saved ${plural(minutes, "minute")} of focus.`);
    } else {
      setMessage("");
    }
    setState((s) => ({
      ...s,
      running: false,
      endAt: null,
      secondsLeft: DURATIONS[s.mode],
    }));
  }

  function switchMode(mode: Mode) {
    if (mode === state.mode) return;
    setMessage("");
    setState((s) => ({
      ...s,
      mode,
      running: false,
      endAt: null,
      secondsLeft: DURATIONS[mode],
    }));
  }

  function selectTask(taskId: string) {
    if (!canChangeTask) return;
    setMessage("");
    setState((s) => ({ ...s, taskId: taskId || null }));
  }

  async function handleAddTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title || taskBusy) return;
    setTaskError("");
    setTaskBusy(true);
    try {
      const created = loggedIn
        ? await addRemoteTask(title)
        : addLocalTask(title);
      setTaskTitle("");
      if (canChangeTask && !state.taskId) {
        setState((s) => ({ ...s, taskId: created.id }));
      }
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : "Could not add your task."
      );
    } finally {
      setTaskBusy(false);
    }
  }

  async function handleToggleTask(task: Task) {
    setTaskError("");
    try {
      if (loggedIn) {
        await updateRemoteTask(task.id, !task.completed);
      } else {
        setLocalTaskCompleted(task.id, !task.completed);
      }
    } catch {
      setTaskError("Could not update that task. Please try again.");
    }
  }

  const caption = state.running
    ? LABELS[state.mode]
    : atStart
      ? LABELS[state.mode]
      : "Paused";

  const hint =
    state.mode === "focus"
      ? `${plural(4 - state.cycle, "focus session")} until a long break`
      : state.mode === "short"
        ? "Short break · 5 min"
        : "Long break · 15 min";
  const openTaskCount = tasks.filter((task) => !task.completed).length;

  return (
    <div className="focus-layout">
      <div className="focus-main">
        <div className="timer" data-mode={state.mode}>
        <div className="mode-tabs" role="tablist" aria-label="Timer mode">
          {MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={state.mode === mode}
              className="mode-tab"
              disabled={state.mode !== mode && !canSwitchMode}
              title={
                state.mode !== mode && !canSwitchMode
                  ? "Reset the timer before switching modes"
                  : undefined
              }
              onClick={() => switchMode(mode)}
            >
              {LABELS[mode]}
            </button>
          ))}
        </div>

        {state.mode === "focus" ? (
          <label className="timer-task">
            <span>Task</span>
            <select
              value={state.taskId ?? ""}
              onChange={(event) => selectTask(event.target.value)}
              disabled={!canChangeTask}
              title={
                !canChangeTask
                  ? "Finish or reset the timer to change tasks"
                  : undefined
              }
            >
              <option value="">No task</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.completed ? `${task.title} (done)` : task.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="clock">
          <svg viewBox="0 0 260 260" aria-hidden="true">
            <circle className="ring-track" cx="130" cy="130" r={RING_RADIUS} />
            <circle
              className="ring-progress"
              cx="130"
              cy="130"
              r={RING_RADIUS}
              strokeDasharray={RING_LENGTH}
              strokeDashoffset={RING_LENGTH * (1 - progress)}
            />
          </svg>
          <div className="clock-text">
            <div className="time" role="timer" aria-live="off">
              {formatClock(state.secondsLeft)}
            </div>
            <div className="mode-caption">{caption}</div>
          </div>
        </div>

        <div className="controls">
          <button type="button" className="btn primary" onClick={toggle}>
            {state.running ? "Pause" : atStart ? "Start" : "Resume"}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={state.mode === "focus" ? stopAndSave : reset}
            disabled={atStart}
          >
            {state.mode === "focus" ? "Stop & save" : "Reset"}
          </button>
        </div>

        <p className="hint" aria-live="polite">
          {message || hint}
        </p>
        </div>
      </div>

      <aside className="card task-sidebar" aria-labelledby="tasks-title">
        <div className="task-head">
          <h2 id="tasks-title">Tasks</h2>
          {tasks.length > 0 ? (
            <span className="task-count">{plural(openTaskCount, "open task")}</span>
          ) : null}
        </div>
        <form className="task-add" onSubmit={handleAddTask}>
          <input
            type="text"
            value={taskTitle}
            onChange={(event) => setTaskTitle(event.target.value)}
            aria-label="New task"
            placeholder="Add a task…"
            maxLength={120}
            required
          />
          <button
            type="submit"
            className="task-add-btn"
            disabled={taskBusy || !taskTitle.trim()}
          >
            {taskBusy ? "Adding…" : "Add"}
          </button>
        </form>
        {taskError ? (
          <p className="profile-msg error task-error" role="alert">
            {taskError}
          </p>
        ) : null}
        {tasks.length === 0 ? (
          <p className="task-empty">
            No tasks yet. Add one to label your focus sessions.
          </p>
        ) : (
          <ul className="task-list">
            {tasks.map((task) => (
              <li
                key={task.id}
                className={task.completed ? "task-row done" : "task-row"}
              >
                <label className="task-check">
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => void handleToggleTask(task)}
                  />
                  <span className="task-title">{task.title}</span>
                </label>
                <button
                  type="button"
                  className={
                    state.taskId === task.id ? "task-use selected" : "task-use"
                  }
                  onClick={() => selectTask(task.id)}
                  disabled={!canChangeTask}
                  aria-pressed={state.taskId === task.id}
                >
                  {state.taskId === task.id ? "Selected" : "Use"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
