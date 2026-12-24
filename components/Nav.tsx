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

export default function Nav() {
  const pathname = usePathname();
  const { ready, configured, user, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const closeProfile = useCallback(() => setProfileOpen(false), []);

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
          <div className="header-right">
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
