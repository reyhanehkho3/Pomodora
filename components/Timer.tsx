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
import {
  addLocalSpace,
  addRemoteSpace,
  fetchRemoteSpaces,
  loadSpaces,
  SPACES_EVENT,
  type Space,
} from "@/lib/spaces";
import { formatClock, plural } from "@/lib/format";
import { useAuth } from "./AuthContext";
import StreakCalendar from "./StreakCalendar";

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
  spaceId: string | null;
};

const INITIAL: TimerState = {
  mode: "focus",
  secondsLeft: DURATIONS.focus,
  running: false,
  endAt: null,
  cycle: 0,
  taskId: null,
  spaceId: null,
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
  taskId: string | null,
  spaceId: string | null,
  completed = true
) {
  if (loggedIn) {
    void addRemoteSession(minutes, taskId, spaceId, completed).catch(() =>
      addFocusSession(minutes, taskId, spaceId, completed)
    );
  } else {
    addFocusSession(minutes, taskId, spaceId, completed);
  }
}

export default function Timer() {
  const [state, setState] = useState<TimerState>(INITIAL);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceName, setSpaceName] = useState("");
  const [spaceFormOpen, setSpaceFormOpen] = useState(false);
  const [spaceBusy, setSpaceBusy] = useState(false);
  const [spaceError, setSpaceError] = useState("");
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
        const spaceId = typeof saved.spaceId === "string" ? saved.spaceId : null;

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
              spaceId,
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
              spaceId,
            });
          }
        } else {
          const left =
            typeof saved.secondsLeft === "number"
              ? Math.min(Math.max(Math.floor(saved.secondsLeft), 0), DURATIONS[mode])
              : DURATIONS[mode];
          setState({
            mode,
            secondsLeft: left > 0 ? left : DURATIONS[mode],
            running: false,
            endAt: null,
            cycle,
            taskId,
            spaceId,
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
      setState((current) => {
        if (!current.taskId) return current;
        const selected = list.find((task) => task.id === current.taskId);
        if (!selected) return { ...current, taskId: null };
        if (
          current.spaceId &&
          selected.spaceId &&
          selected.spaceId !== current.spaceId
        ) {
          return { ...current, taskId: null };
        }
        return current;
      });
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

    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === "pomodoro.tasks.v1") update();
    };

    update();
    window.addEventListener(TASKS_EVENT, update);
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener(TASKS_EVENT, update);
      window.removeEventListener("storage", onStorage);
    };
  }, [authReady, user]);

  // Load spaces for the current account or this browser.
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const applySpaces = (list: Space[]) => {
      if (cancelled) return;
      setSpaces(list);
      setState((current) => {
        const keep =
          current.spaceId && list.some((space) => space.id === current.spaceId);
        const spaceId = keep ? current.spaceId : list[0]?.id ?? null;
        if (spaceId === current.spaceId) return current;
        return { ...current, spaceId, taskId: null };
      });
    };

    const update = () => {
      if (user) {
        fetchRemoteSpaces()
          .then(applySpaces)
          .catch(() => {
            if (!cancelled) setSpaces([]);
          });
      } else {
        applySpaces(loadSpaces());
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === "pomodoro.spaces.v1") update();
    };

    update();
    window.addEventListener(SPACES_EVENT, update);
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener(SPACES_EVENT, update);
      window.removeEventListener("storage", onStorage);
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
        recordFocus(FOCUS_MINUTES, loggedIn, state.taskId, state.spaceId, true);
        const nextCycle = state.cycle + 1;
        if (nextCycle >= 4) {
          setState({
            mode: "long",
            secondsLeft: DURATIONS.long,
            running: false,
            endAt: null,
            cycle: 0,
            taskId: state.taskId,
            spaceId: state.spaceId,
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
            spaceId: state.spaceId,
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
          spaceId: state.spaceId,
        });
        setMessage("Break is over. Ready for the next focus session.");
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [state.running, state.endAt, state.mode, state.cycle, state.taskId, state.spaceId, loggedIn]);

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
  const canChangeSpace = atStart;
  const activeSpace =
    spaces.find((space) => space.id === state.spaceId) ?? spaces[0] ?? null;
  const activeSpaceId = activeSpace?.id ?? null;
  const spaceTasks = activeSpace
    ? tasks.filter(
        (task) => task.spaceId === activeSpace.id || !task.spaceId
      )
    : tasks;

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
      recordFocus(minutes, loggedIn, state.taskId, state.spaceId, false);
      setMessage(
        `Saved ${plural(minutes, "minute")} of focus. Finish a full session to chart a new star.`
      );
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

  function selectSpace(spaceId: string) {
    if (!canChangeSpace || spaceId === activeSpaceId) return;
    setMessage("");
    setSpaceError("");
    setState((s) => ({ ...s, spaceId, taskId: null }));
  }

  async function handleAddSpace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = spaceName.trim();
    if (!name || spaceBusy) return;
    setSpaceError("");
    setSpaceBusy(true);
    try {
      const created = loggedIn
        ? await addRemoteSpace(name)
        : addLocalSpace(name);
      setSpaceName("");
      setSpaceFormOpen(false);
      setSpaces((current) =>
        current.some((space) => space.id === created.id)
          ? current
          : [...current, created]
      );
      if (canChangeSpace) {
        setState((s) => ({ ...s, spaceId: created.id, taskId: null }));
      }
    } catch (error) {
      setSpaceError(
        error instanceof Error ? error.message : "Could not add your space."
      );
    } finally {
      setSpaceBusy(false);
    }
  }

  async function handleAddTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title || taskBusy) return;
    if (!activeSpaceId) {
      setTaskError("Create a space first.");
      return;
    }
    setTaskError("");
    setTaskBusy(true);
    try {
      const created = loggedIn
        ? await addRemoteTask(title, activeSpaceId)
        : addLocalTask(title, activeSpaceId);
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
  const openTaskCount = spaceTasks.filter((task) => !task.completed).length;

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
            <span>
              {activeSpace ? `Task in ${activeSpace.name}` : "Task"}
            </span>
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
              {spaceTasks.map((task) => (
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
              className={[
                "ring-progress",
                state.running ? "is-live" : "",
                state.running && progress > 0.8 ? "is-near-end" : "",
              ].filter(Boolean).join(" ")}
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

      <StreakCalendar />
      <aside className="card task-sidebar" aria-labelledby="tasks-title">
        <div className="space-head">
          <h2 id="spaces-title">Spaces</h2>
          <button
            type="button"
            className="space-new-btn"
            onClick={() => {
              setSpaceFormOpen((open) => !open);
              setSpaceError("");
            }}
            aria-expanded={spaceFormOpen}
            aria-controls="space-add-form"
          >
            {spaceFormOpen ? "Cancel" : "+ New space"}
          </button>
        </div>
        {spaces.length > 0 ? (
          <div className="space-tabs" role="group" aria-label="Spaces">
            {spaces.map((space) => {
              const selected = activeSpaceId === space.id;
              return (
                <button
                  key={space.id}
                  type="button"
                  className="space-tab"
                  data-space-color={space.color}
                  aria-pressed={selected}
                  onClick={() => selectSpace(space.id)}
                  disabled={!canChangeSpace && !selected}
                  title={
                    !canChangeSpace && !selected
                      ? "Finish or reset the timer to switch spaces"
                      : undefined
                  }
                >
                  <span className="space-dot" aria-hidden="true" />
                  <span className="space-tab-name">{space.name}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        {spaceFormOpen ? (
          <form
            id="space-add-form"
            className="space-add"
            onSubmit={handleAddSpace}
          >
            <input
              type="text"
              value={spaceName}
              onChange={(event) => setSpaceName(event.target.value)}
              aria-label="New space name"
              placeholder="New space (e.g. Work)"
              maxLength={30}
              autoFocus
              required
            />
            <button
              type="submit"
              className="space-add-btn"
              disabled={spaceBusy || !spaceName.trim()}
            >
              {spaceBusy ? "Adding…" : "Create"}
            </button>
          </form>
        ) : null}
        {spaceError ? (
          <p className="profile-msg error task-error" role="alert">
            {spaceError}
          </p>
        ) : null}
        <div className="task-head">
          <h2 id="tasks-title">Tasks</h2>
          {spaceTasks.length > 0 ? (
            <span className="task-count">{plural(openTaskCount, "open task")}</span>
          ) : null}
        </div>
        <form className="task-add" onSubmit={handleAddTask}>
          <input
            type="text"
            value={taskTitle}
            onChange={(event) => setTaskTitle(event.target.value)}
            aria-label="New task"
            placeholder={
              activeSpace ? `Add a task to ${activeSpace.name}…` : "Add a task…"
            }
            maxLength={120}
            disabled={!activeSpaceId}
            required
          />
          <button
            type="submit"
            className="task-add-btn"
            disabled={taskBusy || !taskTitle.trim() || !activeSpaceId}
          >
            {taskBusy ? "Adding…" : "Add"}
          </button>
        </form>
        {taskError ? (
          <p className="profile-msg error task-error" role="alert">
            {taskError}
          </p>
        ) : null}
        {!activeSpaceId ? (
          <p className="task-empty">Create a space to start adding tasks.</p>
        ) : spaceTasks.length === 0 ? (
          <p className="task-empty">
            No tasks in {activeSpace?.name ?? "this space"} yet. Add one to label
            your focus sessions.
          </p>
        ) : (
          <ul className="task-list">
            {spaceTasks.map((task) => (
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
