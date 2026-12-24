import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { hashPassword, isValidPassword, normalizeUsername } from "@/lib/auth";
import { createSession } from "@/lib/server-auth";
import { isUniqueViolation, jsonError, readJson } from "@/lib/api";

export async function POST(request: Request) {
  if (!isDbConfigured()) {
    return jsonError("Accounts aren't set up on this server yet.", 503);
  }

  try {
    const body = await readJson(request);
    if (!body) return jsonError("Invalid request.", 400);

    const username = normalizeUsername(body.username);
    if (!username) {
      return jsonError(
        "Username must be 3-20 characters using letters, numbers, or underscores.",
        400
      );
    }
    if (!isValidPassword(body.password)) {
      return jsonError("Password must be at least 6 characters.", 400);
    }

    await ensureSchema();
    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    const passwordHash = await hashPassword(body.password);
    const { rows } = await pool.query(
      "INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username",
      [username, passwordHash]
    );
    const user = {
      id: Number(rows[0].id),
      username: String(rows[0].username),
    };

    await createSession(user.id);
    return Response.json(
      { user: { username: user.username } },
      { status: 201 }
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      return jsonError("That username is already taken.", 409);
    }
    console.error("Register failed:", error);
    return jsonError("Could not create your account. Please try again.", 500);
  }
}
