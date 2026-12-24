export type FocusSession = {
  id: string;
  completedAt: number;
  minutes: number;
  taskId: string | null;
};

const SESSIONS_KEY = "pomodoro.sessions.v1";
export const SESSIONS_EVENT = "pomodoro:sessions";

export function loadSessions(): FocusSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is Omit<FocusSession, "taskId"> & { taskId?: unknown } =>
          !!s &&
          typeof s === "object" &&
          typeof (s as FocusSession).id === "string" &&
          typeof (s as FocusSession).completedAt === "number" &&
          typeof (s as FocusSession).minutes === "number"
      )
      .map((s) => ({
        id: s.id,
        completedAt: s.completedAt,
        minutes: s.minutes,
        taskId: typeof s.taskId === "string" ? s.taskId : null,
      }));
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

export function addFocusSession(minutes: number, taskId: string | null = null) {
  const sessions = loadSessions();
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  sessions.push({ id, completedAt: Date.now(), minutes, taskId });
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
  return data.sessions
    .filter(
      (s): s is Omit<FocusSession, "taskId"> & { taskId?: unknown } =>
        !!s &&
        typeof s === "object" &&
        typeof (s as FocusSession).id === "string" &&
        typeof (s as FocusSession).completedAt === "number" &&
        typeof (s as FocusSession).minutes === "number"
    )
    .map((s) => ({
      id: s.id,
      completedAt: s.completedAt,
      minutes: s.minutes,
      taskId: typeof s.taskId === "string" ? s.taskId : null,
    }));
}

export async function addRemoteSession(
  minutes: number,
  taskId: string | null = null
): Promise<void> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ minutes, taskId }),
  });
  if (!res.ok) throw new Error("Failed to save session");
  window.dispatchEvent(new Event(SESSIONS_EVENT));
}
