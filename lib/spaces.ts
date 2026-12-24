export const SPACE_COLORS = [
  "coral",
  "teal",
  "blue",
  "amber",
  "purple",
] as const;

export type SpaceColor = (typeof SPACE_COLORS)[number];

export type Space = {
  id: string;
  name: string;
  color: SpaceColor;
  createdAt: number;
};

const SPACES_KEY = "pomodoro.spaces.v1";
export const SPACES_EVENT = "pomodoro:spaces";
const DEFAULT_SPACE_NAME = "General";

function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isSpaceColor(value: unknown): value is SpaceColor {
  return (
    typeof value === "string" &&
    (SPACE_COLORS as readonly string[]).includes(value)
  );
}

type StoredSpace = {
  id: string;
  name: string;
  color?: unknown;
  createdAt: number;
};

function isStoredSpace(value: unknown): value is StoredSpace {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as StoredSpace).id === "string" &&
    typeof (value as StoredSpace).name === "string" &&
    typeof (value as StoredSpace).createdAt === "number"
  );
}

function toSpace(value: StoredSpace): Space {
  return {
    id: value.id,
    name: value.name,
    color: isSpaceColor(value.color) ? value.color : "coral",
    createdAt: value.createdAt,
  };
}

function saveSpaces(spaces: Space[], notify = true) {
  try {
    window.localStorage.setItem(SPACES_KEY, JSON.stringify(spaces));
    if (notify) window.dispatchEvent(new Event(SPACES_EVENT));
  } catch {
    // Storage can be full or blocked. The app still works for this visit.
  }
}

function nextColor(count: number): SpaceColor {
  return SPACE_COLORS[count % SPACE_COLORS.length];
}

export function loadSpaces(): Space[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SPACES_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const spaces = parsed.filter(isStoredSpace).map(toSpace);
        if (spaces.length > 0) return spaces;
      }
    }
  } catch {
    // Ignore broken storage data and create the default space below.
  }

  const fallback: Space = {
    id: makeId(),
    name: DEFAULT_SPACE_NAME,
    color: "coral",
    createdAt: Date.now(),
  };
  saveSpaces([fallback], false);
  return [fallback];
}

export function addLocalSpace(name: string): Space {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Enter a space name.");
  if (trimmed.length > 30) {
    throw new Error("Space names can be up to 30 characters.");
  }
  const spaces = loadSpaces();
  if (
    spaces.some(
      (space) => space.name.toLowerCase() === trimmed.toLowerCase()
    )
  ) {
    throw new Error("You already have a space with that name.");
  }
  const space: Space = {
    id: makeId(),
    name: trimmed,
    color: nextColor(spaces.length),
    createdAt: Date.now(),
  };
  saveSpaces([...spaces, space]);
  return space;
}

export function renameLocalSpace(id: string, name: string): Space {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Enter a space name.");
  if (trimmed.length > 30) {
    throw new Error("Space names can be up to 30 characters.");
  }
  const spaces = loadSpaces();
  const target = spaces.find((space) => space.id === id);
  if (!target) throw new Error("Space not found.");
  if (
    spaces.some(
      (space) =>
        space.id !== id &&
        space.name.toLowerCase() === trimmed.toLowerCase()
    )
  ) {
    throw new Error("You already have a space with that name.");
  }
  const updated: Space = { ...target, name: trimmed };
  saveSpaces(spaces.map((space) => (space.id === id ? updated : space)));
  return updated;
}

export async function fetchRemoteSpaces(): Promise<Space[]> {
  const res = await fetch("/api/spaces", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (res.status === 401) return [];
  if (!res.ok) throw new Error("Failed to load spaces");
  const data = (await res.json()) as { spaces?: unknown };
  if (!Array.isArray(data.spaces)) return [];
  return data.spaces.filter(isStoredSpace).map(toSpace);
}

export async function addRemoteSpace(name: string): Promise<Space> {
  const res = await fetch("/api/spaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ name }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    space?: unknown;
    error?: string;
  };
  if (!res.ok || !isStoredSpace(data.space)) {
    throw new Error(data.error ?? "Failed to add space");
  }
  window.dispatchEvent(new Event(SPACES_EVENT));
  return toSpace(data.space);
}

export async function renameRemoteSpace(id: string, name: string): Promise<Space> {
  const res = await fetch("/api/spaces", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ id, name }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    space?: unknown;
    error?: string;
  };
  if (!res.ok || !isStoredSpace(data.space)) {
    throw new Error(data.error ?? "Failed to rename space");
  }
  window.dispatchEvent(new Event(SPACES_EVENT));
  return toSpace(data.space);
}
