"use client";

import { useEffect, useState } from "react";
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
import { DURATIONS, LABELS, useTimer, type Mode } from "./TimerProvider";

const MODES: Mode[] = ["focus", "short", "long"];
const RING_RADIUS = 116;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

export default function Timer() {
  const { state, setState, message, setMessage, toggle, reset, stopAndSave, skipBreak } =
    useTimer();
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

  function switchMode(mode: Mode) {
    if (mode === state.mode) return;
    setMessage("");
    setState((s) => ({
      ...s,
      mode,
      running: false,
      endAt: null,
      sessionId: null,
      ownerId: null,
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
          {state.mode !== "focus" ? (
            <button type="button" className="btn ghost" onClick={skipBreak}>
              Skip break
            </button>
          ) : null}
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
