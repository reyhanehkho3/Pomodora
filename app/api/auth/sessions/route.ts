import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { getCurrentTokenHash, getCurrentUser } from "@/lib/server-auth";
import { jsonError } from "@/lib/api";
import { describeDevice } from "@/lib/device";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDbConfigured()) {
    return jsonError("Accounts aren't set up on this server yet.", 503);
  }

  try {
    await ensureSchema();
    const user = await getCurrentUser();
    if (!user) return jsonError("You need to sign in.", 401);

    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    const tokenHash = await getCurrentTokenHash();
    const { rows } = await pool.query(
      `SELECT session_id, token_hash, user_agent, created_at, last_seen_at, expires_at
         FROM auth_sessions
        WHERE user_id = $1 AND expires_at > $2
        ORDER BY last_seen_at DESC, created_at DESC`,
      [user.id, Date.now()]
    );

    const sessions = rows.map((row) => ({
      id: String(row.session_id),
      device: describeDevice(row.user_agent ? String(row.user_agent) : null),
      createdAt: new Date(row.created_at).getTime(),
      lastSeenAt: new Date(row.last_seen_at).getTime(),
      expiresAt: Number(row.expires_at),
      current: tokenHash !== null && String(row.token_hash) === tokenHash,
    }));

    return Response.json({ sessions });
  } catch (error) {
    console.error("Failed to load sessions:", error);
    return jsonError("Could not load your devices. Please try again.", 500);
  }
}
