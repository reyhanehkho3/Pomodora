"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth, type AccountUser } from "./AuthContext";

type SessionInfo = {
  id: string;
  device: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  current: boolean;
};

type Feedback = { kind: "ok" | "error"; text: string } | null;
type BusyField = "username" | "email" | "password" | null;

type PatchResult = {
  ok: boolean;
  user?: AccountUser;
  error?: string;
};

function formatDate(ms: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(ms));
}

function formatLastSeen(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return formatDate(ms);
}

function FeedbackMessage({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null;
  return (
    <p
      className={`profile-msg ${feedback.kind}`}
      role={feedback.kind === "error" ? "alert" : "status"}
    >
      {feedback.text}
    </p>
  );
}

function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  autoComplete: string;
  placeholder: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-field">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          required
          minLength={minLength}
          maxLength={100}
          placeholder={placeholder}
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

export default function ProfilePanel({ onClose }: { onClose: () => void }) {
  const { user, setUser, logout } = useAuth();
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [usernameFeedback, setUsernameFeedback] = useState<Feedback>(null);
  const [emailFeedback, setEmailFeedback] = useState<Feedback>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null);
  const [busyField, setBusyField] = useState<BusyField>(null);

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const [busySession, setBusySession] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username);
    setEmail(user.email ?? "");
  }, [user]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError("");
    try {
      const res = await fetch("/api/auth/sessions", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => ({}))) as {
        sessions?: SessionInfo[];
        error?: string;
      };
      if (!res.ok) {
        setSessionsError(data.error ?? "Could not load your devices.");
        return;
      }
      setSessions(Array.isArray(data.sessions) ? data.sessions : []);
    } catch {
      setSessionsError("Could not load your devices.");
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function patchProfile(payload: Record<string, string>): Promise<PatchResult> {
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AccountUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        return {
          ok: false,
          error: data.error ?? "Something went wrong. Please try again.",
        };
      }
      setUser(data.user);
      return { ok: true, user: data.user };
    } catch {
      return {
        ok: false,
        error: "Could not reach the server. Check your connection and try again.",
      };
    }
  }

  async function handleUsernameSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyField) return;
    setUsernameFeedback(null);
    setBusyField("username");
    const result = await patchProfile({ username });
    setBusyField(null);
    if (result.ok && result.user) {
      setUsername(result.user.username);
      setUsernameFeedback({ kind: "ok", text: "Username updated." });
    } else {
      setUsernameFeedback({
        kind: "error",
        text: result.error ?? "Could not update username.",
      });
    }
  }

  async function handleEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyField) return;
    setEmailFeedback(null);
    setBusyField("email");
    const result = await patchProfile({ email });
    setBusyField(null);
    if (result.ok && result.user) {
      setEmail(result.user.email ?? "");
      setEmailFeedback({ kind: "ok", text: "Email updated." });
    } else {
      setEmailFeedback({
        kind: "error",
        text: result.error ?? "Could not update email.",
      });
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyField) return;
    setPasswordFeedback(null);
    setBusyField("password");
    const result = await patchProfile({ currentPassword, newPassword });
    setBusyField(null);
    if (result.ok) {
      setCurrentPassword("");
      setNewPassword("");
      setPasswordFeedback({ kind: "ok", text: "Password updated." });
    } else {
      setPasswordFeedback({
        kind: "error",
        text: result.error ?? "Could not update password.",
      });
    }
  }

  async function revokeSession(id: string) {
    if (busySession) return;
    setBusySession(id);
    setSessionsError("");
    try {
      const res = await fetch("/api/auth/sessions/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSessionsError(data.error ?? "Could not log out that device.");
        return;
      }
      await loadSessions();
    } catch {
      setSessionsError("Could not log out that device.");
    } finally {
      setBusySession(null);
    }
  }

  async function revokeOtherSessions() {
    if (busySession) return;
    setBusySession("all");
    setSessionsError("");
    try {
      const res = await fetch("/api/auth/sessions/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ others: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSessionsError(data.error ?? "Could not log out other devices.");
        return;
      }
      await loadSessions();
    } catch {
      setSessionsError("Could not log out other devices.");
    } finally {
      setBusySession(null);
    }
  }

  async function handleLogout() {
    await logout();
    onClose();
  }

  if (!user) return null;

  const otherSessions = sessions.filter((session) => !session.current);

  return (
    <div
      className="profile-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        id="profile-panel"
        className="profile-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
      >
        <div className="profile-head">
          <div>
            <p className="profile-kicker">Account</p>
            <h2 id="profile-title">Profile</h2>
          </div>
          <button
            type="button"
            className="profile-close"
            onClick={onClose}
            aria-label="Close profile"
          >
            ×
          </button>
        </div>

        <div className="profile-body">
          <section className="profile-section">
            <h3>Username</h3>
            <form
              className="profile-form inline"
              onSubmit={handleUsernameSubmit}
            >
              <label className="field">
                <span>Username</span>
                <input
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  minLength={3}
                  maxLength={20}
                  pattern="[A-Za-z0-9_]+"
                />
              </label>
              <button
                type="submit"
                className="profile-save"
                disabled={busyField === "username"}
              >
                {busyField === "username" ? "Saving…" : "Save"}
              </button>
            </form>
            <FeedbackMessage feedback={usernameFeedback} />
          </section>

          <section className="profile-section">
            <h3>Email</h3>
            <form className="profile-form inline" onSubmit={handleEmailSubmit}>
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  maxLength={254}
                />
              </label>
              <button
                type="submit"
                className="profile-save"
                disabled={busyField === "email"}
              >
                {busyField === "email" ? "Saving…" : "Save"}
              </button>
            </form>
            <FeedbackMessage feedback={emailFeedback} />
          </section>

          <section className="profile-section">
            <h3>Password</h3>
            <form
              className="profile-form"
              onSubmit={handlePasswordSubmit}
            >
              <PasswordInput
                id="profile-current-password"
                label="Current password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="Your current password"
              />
              <PasswordInput
                id="profile-new-password"
                label="New password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="At least 6 characters"
                minLength={6}
              />
              <button
                type="submit"
                className="profile-save"
                disabled={busyField === "password"}
              >
                {busyField === "password" ? "Saving…" : "Change password"}
              </button>
            </form>
            <FeedbackMessage feedback={passwordFeedback} />
          </section>

          <section className="profile-section">
            <div className="profile-section-head">
              <h3>Devices</h3>
              {otherSessions.length > 0 ? (
                <button
                  type="button"
                  className="profile-link-btn"
                  onClick={() => void revokeOtherSessions()}
                  disabled={busySession !== null}
                >
                  {busySession === "all"
                    ? "Logging out…"
                    : "Log out other devices"}
                </button>
              ) : null}
            </div>
            <p className="profile-help">
              These are the devices currently signed in to your account.
            </p>
            {sessionsLoading ? (
              <p className="profile-help">Loading devices…</p>
            ) : sessionsError ? (
              <p className="profile-msg error" role="alert">
                {sessionsError}
              </p>
            ) : sessions.length === 0 ? (
              <p className="profile-help">No active sessions found.</p>
            ) : (
              <ul className="session-list">
                {sessions.map((session) => (
                  <li key={session.id} className="session-row">
                    <div className="session-main">
                      <div className="session-device-line">
                        <span className="session-device">{session.device}</span>
                        {session.current ? (
                          <span className="session-badge">This device</span>
                        ) : null}
                      </div>
                      <p className="session-meta">
                        {session.current
                          ? "Active now"
                          : `Last active ${formatLastSeen(session.lastSeenAt)}`}{" "}
                        · Signed in {formatDate(session.createdAt)}
                      </p>
                    </div>
                    {!session.current ? (
                      <button
                        type="button"
                        className="session-logout"
                        onClick={() => void revokeSession(session.id)}
                        disabled={busySession !== null}
                      >
                        {busySession === session.id
                          ? "Logging out…"
                          : "Log out"}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="profile-section profile-support">
            <h3>Help &amp; feedback</h3>
            <p className="profile-help">
              Found a bug, have an idea for a feature, or just want to share a
              comment? Send a note and I&apos;ll take a look.
            </p>
            <a
              className="profile-support-link"
              href="mailto:rkhosravi8506@gmail.com?subject=Pomodora%20feedback"
            >
              rkhosravi8506@gmail.com
            </a>
          </section>
        </div>

        <div className="profile-footer">
          <button
            type="button"
            className="btn ghost profile-logout"
            onClick={() => void handleLogout()}
          >
            Log out of this device
          </button>
        </div>
      </section>
    </div>
  );
}
