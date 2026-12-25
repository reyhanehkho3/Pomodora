export type FocusSession = {
  id: string;
  completedAt: number;
  minutes: number;
  taskId: string | null;
  spaceId: string | null;
  completed: boolean;
};

const SESSIONS_KEY = "pomodoro.sessions.v1";
export const SESSIONS_EVENT = "pomodoro:sessions";

type StoredSession = {
  id: string;
  completedAt: number;
  minutes: number;
  taskId?: unknown;
  spaceId?: unknown;
  completed?: unknown;
};

function isStoredSession(value: unknown): value is StoredSession {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as StoredSession).id === "string" &&
    typeof (value as StoredSession).completedAt === "number" &&
    typeof (value as StoredSession).minutes === "number"
  );
}

function toSession(value: StoredSession): FocusSession {
  return {
    id: value.id,
    completedAt: value.completedAt,
    minutes: value.minutes,
    taskId: typeof value.taskId === "string" ? value.taskId : null,
    spaceId: typeof value.spaceId === "string" ? value.spaceId : null,
    completed: value.completed !== false,
  };
}

export function loadSessions(): FocusSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredSession).map(toSession);
  } catch {
    return [];
  }
}

function saveSessions(sessions: FocusSession[]) {
  try {
    window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    window.dispatchEvent(new Event(SESSIONS_EVENT));
  } catch {
    // Storage can be full or blocked. The timer still works.
  }
}

export function addFocusSession(
  minutes: number,
  taskId: string | null = null,
  spaceId: string | null = null,
  completed = true
) {
  const sessions = loadSessions();
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  sessions.push({
    id,
    completedAt: Date.now(),
    minutes,
    taskId,
    spaceId,
    completed,
  });
  saveSessions(sessions);
}

export async function fetchRemoteSessions(): Promise<FocusSession[]> {
  const res = await fetch("/api/sessions", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (res.status === 401) return [];
  if (!res.ok) throw new Error("Failed to load sessions");
  const data = (await res.json()) as { sessions?: unknown };
  if (!Array.isArray(data.sessions)) return [];
  return data.sessions.filter(isStoredSession).map(toSession);
}

export async function addRemoteSession(
  minutes: number,
  taskId: string | null = null,
  spaceId: string | null = null,
  completed = true
): Promise<void> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ minutes, taskId, spaceId, completed }),
  });
  if (!res.ok) throw new Error("Failed to save session");
  window.dispatchEvent(new Event(SESSIONS_EVENT));
}
