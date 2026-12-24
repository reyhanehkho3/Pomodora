"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthContext";

const LINKS = [
  { href: "/", label: "Timer" },
  { href: "/progress", label: "Progress" },
];

export default function Nav() {
  const pathname = usePathname();
  const { ready, configured, user, logout } = useAuth();

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          <span className="brand-dot" aria-hidden="true" />
          Pomodoro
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
                <span className="account-name" title={user.username}>
                  {user.username}
                </span>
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
  );
}
