"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthContext";
import ProfilePanel from "./ProfilePanel";

const LINKS = [
  { href: "/", label: "Timer" },
  { href: "/progress", label: "Progress" },
];

const THEME_KEY = "pomodoro.theme.v1";
type Theme = "light" | "dark";

export default function Nav() {
  const pathname = usePathname();
  const { ready, configured, user, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("light");
  const closeProfile = useCallback(() => setProfileOpen(false), []);

  useEffect(() => {
    const root = document.documentElement;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(THEME_KEY);
    } catch {}
    const current: Theme =
      stored === "dark" || stored === "light"
        ? stored
        : root.dataset.theme === "dark"
          ? "dark"
          : "light";
    root.dataset.theme = current;
    setTheme(current);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem(THEME_KEY)) return;
      } catch {}
      const next: Theme = event.matches ? "dark" : "light";
      root.dataset.theme = next;
      setTheme(next);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    setProfileOpen(false);
  }, [pathname]);

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Link href="/" className="brand">
            <span className="brand-dot" aria-hidden="true" />
            Pomodora
          </Link>
          <nav className="nav" aria-label="Main">
            {LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={active ? "nav-link active" : "nav-link"}
                  aria-current={active ? "page" : undefined}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <div className="header-account">
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={
                theme === "dark"
                  ? "Switch to light theme"
                  : "Switch to dark theme"
              }
              title={
                theme === "dark"
                  ? "Switch to light theme"
                  : "Switch to dark theme"
              }
            >
              {theme === "dark" ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" />
                </svg>
              )}
            </button>
            {ready && configured ? (
              user ? (
                <div className="account">
                  <button
                    type="button"
                    className="account-trigger"
                    onClick={() => setProfileOpen((open) => !open)}
                    aria-haspopup="dialog"
                    aria-expanded={profileOpen}
                    aria-controls="profile-panel"
                    title={
                      user.email
                        ? `${user.username} · ${user.email}`
                        : user.username
                    }
                  >
                    <span className="account-name">{user.username}</span>
                    <span className="account-caret" aria-hidden="true">
                      ▾
                    </span>
                  </button>
                  <button
                    type="button"
                    className="account-btn"
                    onClick={() => void logout()}
                  >
                    Log out
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  className={
                    pathname === "/login" ? "account-link active" : "account-link"
                  }
                >
                  Sign in
                </Link>
              )
            ) : null}
          </div>
        </div>
      </header>
      {user && profileOpen ? <ProfilePanel onClose={closeProfile} /> : null}
    </>
  );
}
