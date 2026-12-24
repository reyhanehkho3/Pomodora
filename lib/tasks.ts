import { loadSpaces } from "./spaces";

export type Task = {
  id: string;
  title: string;
  completed: boolean;
  createdAt: number;
  spaceId: string | null;
};

const TASKS_KEY = "pomodoro.tasks.v1";
export const TASKS_EVENT = "pomodoro:tasks";

function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type StoredTask = {
  id: string;
  title: string;
  completed: boolean;
  createdAt: number;
  spaceId?: unknown;
};

function isStoredTask(value: unknown): value is StoredTask {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as StoredTask).id === "string" &&
    typeof (value as StoredTask).title === "string" &&
    typeof (value as StoredTask).completed === "boolean" &&
    typeof (value as StoredTask).createdAt === "number"
  );
}

function toTask(value: StoredTask, spaceId: string | null): Task {
  return {
    id: value.id,
    title: value.title,
    completed: value.completed,
    createdAt: value.createdAt,
    spaceId,
  };
}

export function loadTasks(): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TASKS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const spaces = loadSpaces();
    const validSpaceIds = new Set(spaces.map((space) => space.id));
    const fallbackSpaceId = spaces[0]?.id ?? null;
    return parsed.filter(isStoredTask).map((task) => {
      const storedSpaceId =
        typeof task.spaceId === "string" ? task.spaceId : null;
      const spaceId =
        storedSpaceId && validSpaceIds.has(storedSpaceId)
          ? storedSpaceId
          : fallbackSpaceId;
      return toTask(task, spaceId);
    });
  } catch {
    return [];
  }
}

function saveTasks(tasks: Task[]) {
  try {
    window.localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
    window.dispatchEvent(new Event(TASKS_EVENT));
  } catch {
    // Storage can be full or blocked. The app still works for this visit.
  }
}

export function addLocalTask(title: string, spaceId: string): Task {
  if (!spaceId) throw new Error("Create a space first.");
  const task: Task = {
    id: makeId(),
    title: title.trim(),
    completed: false,
    createdAt: Date.now(),
    spaceId,
  };
  saveTasks([...loadTasks(), task]);
  return task;
}

export function setLocalTaskCompleted(
  id: string,
  completed: boolean
): Task | null {
  const tasks = loadTasks();
  let updated: Task | null = null;
  const next = tasks.map((task) => {
    if (task.id !== id) return task;
    updated = { ...task, completed };
    return updated;
  });
  saveTasks(next);
  return updated;
}

function normalizeRemoteTask(
  task: StoredTask,
  fallbackSpaceId: string | null = null
): Task {
  const spaceId =
    typeof task.spaceId === "string" ? task.spaceId : fallbackSpaceId;
  return toTask(task, spaceId);
}

export function setLocalTaskSpace(id: string, spaceId: string): Task | null {
  const tasks = loadTasks();
  let updated: Task | null = null;
  const next = tasks.map((task) => {
    if (task.id !== id) return task;
    updated = { ...task, spaceId };
    return updated;
  });
  saveTasks(next);
  return updated;
}

export async function fetchRemoteTasks(): Promise<Task[]> {
  const res = await fetch("/api/tasks", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (res.status === 401) return [];
  if (!res.ok) throw new Error("Failed to load tasks");
  const data = (await res.json()) as { tasks?: unknown };
  if (!Array.isArray(data.tasks)) return [];
  return data.tasks.filter(isStoredTask).map((task) => normalizeRemoteTask(task));
}

export async function addRemoteTask(
  title: string,
  spaceId: string
): Promise<Task> {
  const res = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ title, spaceId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    task?: unknown;
    error?: string;
  };
  if (!res.ok || !isStoredTask(data.task)) {
    throw new Error(data.error ?? "Failed to add task");
  }
  window.dispatchEvent(new Event(TASKS_EVENT));
  return normalizeRemoteTask(data.task);
}

export async function updateRemoteTask(
  id: string,
  completed: boolean
): Promise<Task> {
  const res = await fetch("/api/tasks", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ id, completed }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    task?: unknown;
    error?: string;
  };
  if (!res.ok || !isStoredTask(data.task)) {
    throw new Error(data.error ?? "Failed to update task");
  }
  window.dispatchEvent(new Event(TASKS_EVENT));
  return normalizeRemoteTask(data.task);
}

export async function moveRemoteTask(id: string, spaceId: string): Promise<Task> {
  const res = await fetch("/api/tasks", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ id, spaceId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    task?: unknown;
    error?: string;
  };
  if (!res.ok || !isStoredTask(data.task)) {
    throw new Error(data.error ?? "Failed to move task");
  }
  window.dispatchEvent(new Event(TASKS_EVENT));
  return normalizeRemoteTask(data.task);
}
