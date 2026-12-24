import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { getCurrentTokenHash, getCurrentUser } from "@/lib/server-auth";
import { jsonError, readJson } from "@/lib/api";

export async function POST(request: Request) {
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

    const tokenHash = await getCurrentTokenHash();

    if (body.others === true) {
      await pool.query(
        "DELETE FROM auth_sessions WHERE user_id = $1 AND token_hash <> $2",
        [user.id, tokenHash ?? ""]
      );
      return Response.json({ ok: true });
    }

    if (typeof body.id !== "string" || !body.id) {
      return jsonError("Choose a device to log out.", 400);
    }

    const { rows } = await pool.query(
      `SELECT token_hash
         FROM auth_sessions
        WHERE user_id = $1 AND session_id = $2`,
      [user.id, body.id]
    );
    const target = rows[0];
    if (!target) return Response.json({ ok: true });
    if (tokenHash !== null && String(target.token_hash) === tokenHash) {
      return jsonError("Use Log out to end this session.", 400);
    }

    await pool.query(
      "DELETE FROM auth_sessions WHERE user_id = $1 AND session_id = $2",
      [user.id, body.id]
    );
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Failed to revoke session:", error);
    return jsonError("Could not log out that device. Please try again.", 500);
  }
}
