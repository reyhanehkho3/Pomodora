"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type AccountUser = {
  id: string;
  username: string;
  email: string | null;
};

type AuthContextValue = {
  ready: boolean;
  configured: boolean;
  user: AccountUser | null;
  setUser: (user: AccountUser | null) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [user, setUserState] = useState<AccountUser | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) {
        setUserState(null);
        return;
      }
      const data = (await res.json()) as {
        configured?: boolean;
        user?: AccountUser | null;
      };
      setConfigured(Boolean(data.configured));
      setUserState(data.user ?? null);
    } catch {
      setUserState(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setUser = useCallback((next: AccountUser | null) => {
    setUserState(next);
    if (next) setConfigured(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      const timer = JSON.parse(localStorage.getItem("pomodoro.timer.v1") ?? "null");
      if (timer?.running && !window.confirm("A timer is running. Log out and discard it?")) {
        return;
      }
    } catch {
      // Unreadable timer data: nothing to protect.
    }
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // Still clear the client state.
    }
    window.dispatchEvent(new Event("pomodoro:logout"));
    setUserState(null);
  }, []);

  const value = useMemo(
    () => ({ ready, configured, user, setUser, refresh, logout }),
    [ready, configured, user, setUser, refresh, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
