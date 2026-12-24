import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { isValidPassword, normalizeUsername, verifyPassword } from "@/lib/auth";
import { createSession } from "@/lib/server-auth";
import { jsonError, readJson } from "@/lib/api";

export async function POST(request: Request) {
  if (!isDbConfigured()) {
    return jsonError("Accounts aren't set up on this server yet.", 503);
  }

  try {
    const body = await readJson(request);
    if (!body) return jsonError("Invalid request.", 400);

    const username = normalizeUsername(body.username);
    if (!username || !isValidPassword(body.password)) {
      return jsonError("Wrong username or password.", 401);
    }

    await ensureSchema();
    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    const { rows } = await pool.query(
      "SELECT id, username, password_hash FROM users WHERE username = $1",
      [username]
    );
    const row = rows[0];
    if (!row) return jsonError("Wrong username or password.", 401);

    const valid = await verifyPassword(body.password, String(row.password_hash));
    if (!valid) return jsonError("Wrong username or password.", 401);

    await createSession(Number(row.id));
    return Response.json({ user: { username: String(row.username) } });
  } catch (error) {
    console.error("Login failed:", error);
    return jsonError("Could not sign you in. Please try again.", 500);
  }
}
