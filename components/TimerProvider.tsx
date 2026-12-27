"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { flushPending, newId, recordSession } from "@/lib/sessions";
import { formatClock, plural } from "@/lib/format";
import { useAuth } from "./AuthContext";

export type Mode = "focus" | "short" | "long";

export const DURATIONS: Record<Mode, number> = {
  focus: 25 * 60,
  short: 5 * 60,
  long: 15 * 60,
};

export const LABELS: Record<Mode, string> = {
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
  /** Id of the current session, used to save it only once. */
  sessionId: string | null;
  /** Account that started the session; null for a guest. */
  ownerId: string | null;
};

const INITIAL: TimerState = {
  mode: "focus",
  secondsLeft: DURATIONS.focus,
  running: false,
  endAt: null,
  cycle: 0,
  taskId: null,
  spaceId: null,
  sessionId: null,
  ownerId: null,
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

const IDLE = { running: false, endAt: null, sessionId: null, ownerId: null };

/** Turns stored data into a valid state. Returns null if it is unreadable. */
function parseState(raw: string | null): TimerState | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<TimerState>;
    const mode: Mode =
      saved.mode === "short" || saved.mode === "long" ? saved.mode : "focus";
    const text = (v: unknown) => (typeof v === "string" ? v : null);
    const running = Boolean(saved.running) && typeof saved.endAt === "number";
    const rawLeft = running
      ? Math.ceil(((saved.endAt as number) - Date.now()) / 1000)
      : typeof saved.secondsLeft === "number" && saved.secondsLeft > 0
        ? saved.secondsLeft
        : DURATIONS[mode];
    return {
      mode,
      // A running timer that already ended keeps 0 and is finished by the tick.
      secondsLeft: Math.min(Math.max(Math.floor(rawLeft), 0), DURATIONS[mode]),
      running,
      endAt: running ? (saved.endAt as number) : null,
      cycle:
        typeof saved.cycle === "number" && saved.cycle >= 0 && saved.cycle < 4
          ? Math.floor(saved.cycle)
          : 0,
      taskId: text(saved.taskId),
      spaceId: text(saved.spaceId),
      sessionId: text(saved.sessionId) ?? (running ? newId() : null),
      ownerId: text(saved.ownerId),
    };
  } catch {
    return null;
  }
}

type TimerContextValue = {
  state: TimerState;
  setState: Dispatch<SetStateAction<TimerState>>;
  message: string;
  setMessage: (message: string) => void;
  toggle: () => void;
  reset: () => void;
  stopAndSave: () => void;
  skipBreak: () => void;
};

const TimerContext = createContext<TimerContextValue | null>(null);

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error("useTimer must be used inside TimerProvider");
  return ctx;
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<TimerState>(INITIAL);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const { ready: authReady, user } = useAuth();
  const userId = user?.id ?? null;

  // Restore the timer, and follow changes made in other tabs.
  useEffect(() => {
    try {
      const saved = parseState(localStorage.getItem(STORAGE_KEY));
      if (saved) setState(saved);
    } catch {
      // Storage is blocked. Use the default timer.
    }
    setReady(true);

    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = parseState(event.newValue);
      if (next) setState(next);
    };
    const onLogout = () => {
      setState(INITIAL);
      setMessage("");
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("pomodoro:logout", onLogout);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pomodoro:logout", onLogout);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    // While running, only endAt matters, so the stored value does not change every second.
    const stored = state.running
      ? { ...state, secondsLeft: DURATIONS[state.mode] }
      : state;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Ignore storage errors.
    }
  }, [state, ready]);

  // Send sessions that could not be saved earlier.
  useEffect(() => {
    if (!userId) return;
    const flush = () => void flushPending(userId);
    flush();
    window.addEventListener("online", flush);
    const id = window.setInterval(flush, 60_000);
    return () => {
      window.removeEventListener("online", flush);
      window.clearInterval(id);
    };
  }, [userId]);

  // Count down on every page.
  useEffect(() => {
    if (!ready || !authReady || !state.running || state.endAt === null) return;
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
      const away = Date.now() - endAt > 5000 ? " (it ended while you were away)" : "";

      if (state.mode !== "focus") {
        setState({ ...state, ...IDLE, mode: "focus", secondsLeft: DURATIONS.focus });
        setMessage(`Break is over${away}. Ready for the next focus session.`);
        return;
      }

      recordSession(state.ownerId, {
        id: state.sessionId ?? newId(),
        minutes: DURATIONS.focus / 60,
        completedAt: endAt,
        taskId: state.taskId,
        spaceId: state.spaceId,
        completed: true,
      });
      const cycle = state.cycle + 1;
      const mode: Mode = cycle >= 4 ? "long" : "short";
      setState({
        ...state,
        ...IDLE,
        mode,
        secondsLeft: DURATIONS[mode],
        cycle: cycle % 4,
      });
      setMessage(`Focus session done${away}. Take a ${mode} break.`);
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [ready, authReady, state]);

  // Show the time in the browser tab while the timer runs.
  useEffect(() => {
    document.title = state.running
      ? `${formatClock(state.secondsLeft)} · ${LABELS[state.mode]} — Pomodora`
      : "Pomodora";
  }, [state.running, state.secondsLeft, state.mode]);

  function toggle() {
    setMessage("");
    const sessionId = newId();
    setState((s) => {
      if (s.running) {
        const left = s.endAt
          ? Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000))
          : s.secondsLeft;
        return { ...s, running: false, endAt: null, secondsLeft: left };
      }
      const left = s.secondsLeft > 0 ? s.secondsLeft : DURATIONS[s.mode];
      return {
        ...s,
        running: true,
        endAt: Date.now() + left * 1000,
        sessionId: s.sessionId ?? sessionId,
        ownerId: s.sessionId ? s.ownerId : userId,
      };
    });
  }

  function reset() {
    setMessage("");
    setState((s) => ({ ...s, ...IDLE, secondsLeft: DURATIONS[s.mode] }));
  }

  function stopAndSave() {
    const left =
      state.running && state.endAt !== null
        ? Math.ceil((state.endAt - Date.now()) / 1000)
        : state.secondsLeft;
    const elapsed = DURATIONS[state.mode] - left;
    reset();
    if (elapsed < 60) {
      setMessage("Less than a minute, so nothing was saved.");
      return;
    }
    const minutes = Math.round(elapsed / 60);
    recordSession(state.ownerId, {
      id: state.sessionId ?? newId(),
      minutes,
      completedAt: Date.now(),
      taskId: state.taskId,
      spaceId: state.spaceId,
      completed: false,
    });
    setMessage(`Saved ${plural(minutes, "minute")} of focus.`);
  }

  function skipBreak() {
    setMessage("");
    setState((s) => ({ ...s, ...IDLE, mode: "focus", secondsLeft: DURATIONS.focus }));
  }

  return (
    <TimerContext.Provider
      value={{ state, setState, message, setMessage, toggle, reset, stopAndSave, skipBreak }}
    >
      {children}
    </TimerContext.Provider>
  );
}
