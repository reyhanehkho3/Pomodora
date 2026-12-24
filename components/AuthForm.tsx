"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, type AccountUser } from "./AuthContext";

type Mode = "login" | "register";

export default function AuthForm() {
  const router = useRouter();
  const { ready, configured, user, setUser } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace("/progress");
  }, [ready, user, router]);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setError("");
    setPassword("");
    setShowPassword(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);

    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(
          mode === "login"
            ? { identifier: username, password }
            : { username, email, password }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AccountUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      setUser(data.user);
      router.push("/progress");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return <p className="loading">Loading…</p>;
  }

  if (!configured) {
    return (
      <div className="card empty">
        <h2>Accounts are not set up yet</h2>
        <p>
          This server does not have a database connected. Your progress will
          stay in this browser for now.
        </p>
      </div>
    );
  }

  if (user) {
    return <p className="loading">Redirecting…</p>;
  }

  return (
    <div className="card auth-card">
      <div className="auth-tabs" role="tablist" aria-label="Account">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className="auth-tab"
          onClick={() => switchMode("login")}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className="auth-tab"
          onClick={() => switchMode("register")}
        >
          Create account
        </button>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="field">
          <span>{mode === "login" ? "Username or email" : "Username"}</span>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={3}
            maxLength={mode === "register" ? 20 : 254}
            pattern={mode === "register" ? "[A-Za-z0-9_]+" : undefined}
            placeholder={
              mode === "login" ? "username or you@example.com" : "e.g. reyhaneh"
            }
          />
        </label>
        {mode === "register" ? (
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={254}
              placeholder="you@example.com"
            />
          </label>
        ) : null}
        <div className="field">
          <label htmlFor="auth-password">Password</label>
          <div className="password-field">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              minLength={6}
              maxLength={100}
              placeholder={
                mode === "register" ? "At least 6 characters" : "Your password"
              }
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              aria-controls="auth-password"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : "Create account"}
        </button>
      </form>

      <p className="auth-note">
        {mode === "login"
          ? "New here? Create an account to sync your focus sessions."
          : "Usernames can use letters, numbers, and underscores (3–20 characters). We'll use your email to identify your account."}
      </p>
    </div>
  );
}
