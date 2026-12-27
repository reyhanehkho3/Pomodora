import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { isValidPassword, verifyPassword } from "@/lib/auth";
import { createSession } from "@/lib/server-auth";
import { jsonError, readJson } from "@/lib/api";
import { clientIp, tooManyAttempts } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!isDbConfigured()) {
    return jsonError("Accounts aren't set up on this server yet.", 503);
  }

  try {
    const body = await readJson(request);
    if (!body) return jsonError("Invalid request.", 400);

    const rawIdentifier = body.identifier ?? body.username;
    const identifier =
      typeof rawIdentifier === "string"
        ? rawIdentifier.trim().toLowerCase()
        : "";
    if (
      !identifier ||
      identifier.length > 254 ||
      !isValidPassword(body.password)
    ) {
      return jsonError("Wrong username, email, or password.", 401);
    }

    await ensureSchema();
    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    const ip = clientIp(request);
    const window = 15 * 60 * 1000;
    if (
      (await tooManyAttempts(pool, `login:${ip}:${identifier}`, 10, window)) ||
      (await tooManyAttempts(pool, `login-ip:${ip}`, 50, window))
    ) {
      return jsonError("Too many attempts. Please wait 15 minutes and try again.", 429);
    }

    const { rows } = await pool.query(
      `SELECT id, public_id, username, email, password_hash
         FROM users
        WHERE username = $1 OR (email IS NOT NULL AND LOWER(email) = $1)
        LIMIT 1`,
      [identifier]
    );
    const row = rows[0];
    if (!row) return jsonError("Wrong username, email, or password.", 401);

    const valid = await verifyPassword(body.password, String(row.password_hash));
    if (!valid) return jsonError("Wrong username, email, or password.", 401);

    await createSession(Number(row.id));
    return Response.json({
      user: {
        id: String(row.public_id ?? row.id),
        username: String(row.username),
        email: row.email ? String(row.email) : null,
      },
    });
  } catch (error) {
    console.error("Login failed:", error);
    return jsonError("Could not sign you in. Please try again.", 500);
  }
}
