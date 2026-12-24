import { cookies, headers } from "next/headers";
import { randomBytes, randomUUID } from "node:crypto";
import { ensureSchema, getPool } from "./db";
import { hashToken } from "./auth";

export const SESSION_COOKIE = "pomodoro_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export type AuthUser = {
  id: number;
  publicId: string;
  username: string;
  email: string | null;
};

export async function createSession(userId: number): Promise<void> {
  await ensureSchema();
  const pool = getPool();
  if (!pool) throw new Error("Database is not configured");

  const token = randomBytes(32).toString("hex");
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
  const userAgent = (await headers()).get("user-agent");
  const userAgentValue = userAgent ? userAgent.slice(0, 500) : null;

  await pool.query("DELETE FROM auth_sessions WHERE expires_at <= $1", [
    Date.now(),
  ]);
  await pool.query(
    `INSERT INTO auth_sessions
       (token_hash, session_id, user_id, expires_at, user_agent)
     VALUES ($1, $2, $3, $4, $5)`,
    [hashToken(token), randomUUID(), userId, expiresAt, userAgentValue]
  );

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensureSchema();

  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);
  await pool.query(
    `UPDATE auth_sessions
        SET last_seen_at = NOW()
      WHERE token_hash = $1
        AND last_seen_at < NOW() - INTERVAL '5 minutes'`,
    [tokenHash]
  );
  const { rows } = await pool.query(
    `SELECT u.id, u.public_id, u.username, u.email, s.expires_at
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1`,
    [tokenHash]
  );
  const row = rows[0];
  if (!row) return null;

  if (Number(row.expires_at) <= Date.now()) {
    await pool.query("DELETE FROM auth_sessions WHERE token_hash = $1", [
      tokenHash,
    ]);
    return null;
  }

  return {
    id: Number(row.id),
    publicId: row.public_id ? String(row.public_id) : String(row.id),
    username: String(row.username),
    email: row.email ? String(row.email) : null,
  };
}

export async function getCurrentTokenHash(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  try {
    if (token) {
      const pool = getPool();
      if (pool) {
        await ensureSchema();
        await pool.query("DELETE FROM auth_sessions WHERE token_hash = $1", [
          hashToken(token),
        ]);
      }
    }
  } finally {
    store.delete(SESSION_COOKIE);
  }
}
