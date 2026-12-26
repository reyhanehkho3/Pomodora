"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthContext";
import SettingsPanel from "./SettingsPanel";

const LINKS = [
  { href: "/", label: "Timer" },
  { href: "/progress", label: "Progress" },
];

export default function Nav() {
  const pathname = usePathname();
  const { ready, configured, user, logout } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const showSettings = ready && (Boolean(user) || !configured);

  useEffect(() => {
    setSettingsOpen(false);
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
            {showSettings ? (
              <button
                type="button"
                className="settings-btn"
                onClick={() => setSettingsOpen((open) => !open)}
                aria-label={settingsOpen ? "Close settings" : "Open settings"}
                aria-haspopup="dialog"
                aria-expanded={settingsOpen}
                aria-controls="settings-panel"
                title="Settings"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
                  <circle cx="15" cy="6" r="2" />
                  <circle cx="9" cy="12" r="2" />
                  <circle cx="17" cy="18" r="2" />
                </svg>
              </button>
            ) : null}
            {ready && configured ? (
              user ? (
                <div className="account">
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
      {settingsOpen && (user || !configured) ? (
        <SettingsPanel onClose={closeSettings} />
      ) : null}
    </>
  );
}
