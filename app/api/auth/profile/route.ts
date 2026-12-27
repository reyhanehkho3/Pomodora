import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import {
  hashPassword,
  isValidPassword,
  normalizeEmail,
  normalizeUsername,
  verifyPassword,
} from "@/lib/auth";
import { getCurrentTokenHash, getCurrentUser } from "@/lib/server-auth";
import { isUniqueViolation, jsonError, readJson } from "@/lib/api";
import type { Pool } from "pg";

async function loadUser(pool: Pool, id: number) {
  const { rows } = await pool.query(
    "SELECT public_id, username, email FROM users WHERE id = $1",
    [id]
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: String(row.public_id),
    username: String(row.username),
    email: row.email ? String(row.email) : null,
  };
}

export async function PATCH(request: Request) {
  if (!isDbConfigured()) {
    return jsonError("Accounts aren't set up on this server yet.", 503);
  }

  try {
    const body = await readJson(request);
    if (!body) return jsonError("Invalid request.", 400);

    await ensureSchema();
    const user = await getCurrentUser();
    if (!user) return jsonError("You need to sign in.", 401);

    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    if ("username" in body) {
      const username = normalizeUsername(body.username);
      if (!username) {
        return jsonError(
          "Username must be 3-20 characters using letters, numbers, or underscores.",
          400
        );
      }
      const taken = await pool.query(
        "SELECT 1 FROM users WHERE username = $1 AND id <> $2 LIMIT 1",
        [username, user.id]
      );
      if (taken.rows.length > 0) {
        return jsonError("That username is already taken.", 409);
      }
      await pool.query("UPDATE users SET username = $1 WHERE id = $2", [
        username,
        user.id,
      ]);
      const updated = await loadUser(pool, user.id);
      return Response.json({ user: updated });
    }

    if ("email" in body) {
      const email = normalizeEmail(body.email);
      if (!email) {
        return jsonError("Enter a valid email address.", 400);
      }
      const taken = await pool.query(
        `SELECT 1 FROM users
          WHERE email IS NOT NULL AND LOWER(email) = $1 AND id <> $2
          LIMIT 1`,
        [email, user.id]
      );
      if (taken.rows.length > 0) {
        return jsonError("An account with that email already exists.", 409);
      }
      await pool.query("UPDATE users SET email = $1 WHERE id = $2", [
        email,
        user.id,
      ]);
      const updated = await loadUser(pool, user.id);
      return Response.json({ user: updated });
    }

    if ("newPassword" in body) {
      if (
        typeof body.currentPassword !== "string" ||
        typeof body.newPassword !== "string"
      ) {
        return jsonError("Enter your current and new password.", 400);
      }
      if (!isValidPassword(body.newPassword)) {
        return jsonError("New password must be at least 6 characters.", 400);
      }
      const { rows } = await pool.query(
        "SELECT password_hash FROM users WHERE id = $1",
        [user.id]
      );
      if (!rows[0]) return jsonError("Your account could not be found.", 404);
      const valid = await verifyPassword(
        body.currentPassword,
        String(rows[0].password_hash)
      );
      if (!valid) {
        return jsonError("Current password is incorrect.", 400);
      }
      const passwordHash = await hashPassword(body.newPassword);
      await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
        passwordHash,
        user.id,
      ]);
      // Log out every other device.
      await pool.query(
        "DELETE FROM auth_sessions WHERE user_id = $1 AND token_hash <> $2",
        [user.id, (await getCurrentTokenHash()) ?? ""]
      );
      return Response.json({
        user: {
          id: user.publicId,
          username: user.username,
          email: user.email,
        },
      });
    }

    return jsonError("Nothing to update.", 400);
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
    console.error("Profile update failed:", error);
    return jsonError("Could not update your profile. Please try again.", 500);
  }
}
