import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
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

  await pool.query("DELETE FROM auth_sessions WHERE expires_at <= $1", [
    Date.now(),
  ]);
  await pool.query(
    "INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [hashToken(token), userId, expiresAt]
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
