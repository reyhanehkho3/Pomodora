import { randomUUID } from "node:crypto";
import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import {
  hashPassword,
  isValidPassword,
  normalizeEmail,
  normalizeUsername,
} from "@/lib/auth";
import { createSession } from "@/lib/server-auth";
import { isUniqueViolation, jsonError, readJson } from "@/lib/api";
import { clientIp, tooManyAttempts } from "@/lib/rate-limit";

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
    const email = normalizeEmail(body.email);
    if (!email) {
      return jsonError("Enter a valid email address.", 400);
    }
    if (!isValidPassword(body.password)) {
      return jsonError("Password must be at least 6 characters.", 400);
    }

    await ensureSchema();
    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    if (await tooManyAttempts(pool, `register:${clientIp(request)}`, 10, 60 * 60 * 1000)) {
      return jsonError("Too many sign-ups from this network. Try again later.", 429);
    }

    const existing = await pool.query(
      `SELECT username, email
         FROM users
        WHERE username = $1 OR (email IS NOT NULL AND LOWER(email) = $2)
        LIMIT 2`,
      [username, email]
    );
    if (
      existing.rows.some(
        (row) => String(row.username).toLowerCase() === username
      )
    ) {
      return jsonError("That username is already taken.", 409);
    }
    if (
      existing.rows.some(
        (row) => row.email && String(row.email).toLowerCase() === email
      )
    ) {
      return jsonError("An account with that email already exists.", 409);
    }

    const passwordHash = await hashPassword(body.password);
    const { rows } = await pool.query(
      `INSERT INTO users (public_id, username, email, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, public_id, username, email`,
      [randomUUID(), username, email, passwordHash]
    );
    const user = {
      id: String(rows[0].public_id),
      username: String(rows[0].username),
      email: String(rows[0].email),
    };

    await createSession(Number(rows[0].id));
    return Response.json({ user }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const detail =
        error && typeof error === "object" && "detail" in error
          ? String(error.detail)
          : "";
      if (detail.includes("email")) {
        return jsonError("An account with that email already exists.", 409);
      }
      return jsonError("That username is already taken.", 409);
    }
    console.error("Register failed:", error);
    return jsonError("Could not create your account. Please try again.", 500);
  }
}
