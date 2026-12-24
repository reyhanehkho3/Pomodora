export type Task = {
  id: string;
  title: string;
  completed: boolean;
  createdAt: number;
};

const TASKS_KEY = "pomodoro.tasks.v1";
export const TASKS_EVENT = "pomodoro:tasks";

function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isTask(value: unknown): value is Task {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as Task).id === "string" &&
    typeof (value as Task).title === "string" &&
    typeof (value as Task).completed === "boolean" &&
    typeof (value as Task).createdAt === "number"
  );
}

export function loadTasks(): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TASKS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isTask);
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

export function addLocalTask(title: string): Task {
  const task: Task = {
    id: makeId(),
    title: title.trim(),
    completed: false,
    createdAt: Date.now(),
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

export async function fetchRemoteTasks(): Promise<Task[]> {
  const res = await fetch("/api/tasks", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (res.status === 401) return [];
  if (!res.ok) throw new Error("Failed to load tasks");
  const data = (await res.json()) as { tasks?: unknown };
  if (!Array.isArray(data.tasks)) return [];
  return data.tasks.filter(isTask);
}

export async function addRemoteTask(title: string): Promise<Task> {
  const res = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ title }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    task?: Task;
    error?: string;
  };
  if (!res.ok || !data.task) {
    throw new Error(data.error ?? "Failed to add task");
  }
  window.dispatchEvent(new Event(TASKS_EVENT));
  return data.task;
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
    task?: Task;
    error?: string;
  };
  if (!res.ok || !data.task) {
    throw new Error(data.error ?? "Failed to update task");
  }
  window.dispatchEvent(new Event(TASKS_EVENT));
  return data.task;
}
