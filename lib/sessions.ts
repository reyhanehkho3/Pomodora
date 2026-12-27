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

const PENDING_KEY = "pomodoro.pending.v1";
type PendingSession = FocusSession & { ownerId: string };

export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID is missing on plain http (for example a phone on the local network).
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)
  );
}

function loadPending(): PendingSession[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as PendingSession[]) : [];
  } catch {
    return [];
  }
}

function savePending(list: PendingSession[]) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  } catch {
    // Storage can be full or blocked.
  }
}

/** Saves a session once. Account sessions wait in a queue until the server has them. */
export function recordSession(ownerId: string | null, session: FocusSession) {
  if (!ownerId) {
    const sessions = loadSessions();
    if (!sessions.some((s) => s.id === session.id)) {
      saveSessions([...sessions, session]);
    }
    return;
  }
  const pending = loadPending();
  if (!pending.some((s) => s.id === session.id)) {
    savePending([...pending, { ...session, ownerId }]);
  }
  void flushPending(ownerId);
}

export async function flushPending(ownerId: string): Promise<void> {
  for (const item of loadPending().filter((s) => s.ownerId === ownerId)) {
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(item),
      });
      // 400 means the data is invalid and will never be accepted. Other errors are retried.
      if (!res.ok && res.status !== 400) return;
      savePending(loadPending().filter((s) => s.id !== item.id));
      if (res.ok) window.dispatchEvent(new Event(SESSIONS_EVENT));
    } catch {
      return;
    }
  }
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

