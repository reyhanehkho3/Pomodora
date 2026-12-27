import { randomUUID } from "node:crypto";
import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { getCurrentUser } from "@/lib/server-auth";
import { jsonError, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDbConfigured()) {
    return jsonError("Accounts aren't set up on this server yet.", 503);
  }

  try {
    await ensureSchema();
    const user = await getCurrentUser();
    if (!user) return jsonError("You need to sign in first.", 401);

    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    const { rows } = await pool.query(
      `SELECT id, minutes, completed_at, task_id, space_id, completed
         FROM focus_sessions
        WHERE user_id = $1
        ORDER BY completed_at DESC`,
      [user.id]
    );

    return Response.json({
      sessions: rows.map((row) => ({
        id: String(row.id),
        minutes: Number(row.minutes),
        completedAt: Number(row.completed_at),
        taskId: row.task_id ? String(row.task_id) : null,
        spaceId: row.space_id ? String(row.space_id) : null,
        completed: row.completed !== false,
      })),
    });
  } catch (error) {
    console.error("Failed to load sessions:", error);
    return jsonError("Could not load your progress.", 500);
  }
}

export async function POST(request: Request) {
  if (!isDbConfigured()) {
    return jsonError("Accounts aren't set up on this server yet.", 503);
  }

  try {
    await ensureSchema();
    const user = await getCurrentUser();
    if (!user) return jsonError("You need to sign in first.", 401);

    const pool = getPool();
    if (!pool) return jsonError("Accounts aren't set up on this server yet.", 503);

    const body = await readJson(request);
    if (!body) return jsonError("Invalid request.", 400);

    const minutes = Number(body.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      return jsonError("Minutes must be a whole number between 1 and 180.", 400);
    }
    const completed =
      typeof body.completed === "boolean" ? body.completed : true;

    // Another account is logged in: keep the session queued for its owner.
    if (typeof body.ownerId === "string" && body.ownerId !== user.publicId) {
      return jsonError("This session belongs to another account.", 409);
    }

    let taskId =
      typeof body.taskId === "string" && body.taskId.trim()
        ? body.taskId.trim()
        : null;
    let taskSpaceId: string | null = null;
    if (taskId) {
      const task = await pool.query(
        "SELECT space_id FROM tasks WHERE id = $1 AND user_id = $2",
        [taskId, user.id]
      );
      if (task.rows.length === 0) {
        // Keep the focus time even if the task is gone.
        taskId = null;
      }
      taskSpaceId = task.rows[0]?.space_id
        ? String(task.rows[0].space_id)
        : null;
    }

    let spaceId =
      typeof body.spaceId === "string" && body.spaceId.trim()
        ? body.spaceId.trim()
        : taskSpaceId;
    if (spaceId) {
      const space = await pool.query(
        "SELECT 1 FROM spaces WHERE id = $1 AND user_id = $2",
        [spaceId, user.id]
      );
      if (space.rows.length === 0) {
        spaceId = null;
      }
    }

    // The client id makes retries and second tabs harmless.
    const id =
      typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id)
        ? body.id
        : randomUUID();
    const now = Date.now();
    const requested = Number(body.completedAt);
    const completedAt =
      Number.isInteger(requested) &&
      requested <= now &&
      requested > now - 30 * 24 * 60 * 60 * 1000
        ? requested
        : now;
    await pool.query(
      `INSERT INTO focus_sessions
         (id, user_id, minutes, completed_at, task_id, space_id, completed)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [id, user.id, minutes, completedAt, taskId, spaceId, completed]
    );

    return Response.json(
      { session: { id, minutes, completedAt, taskId, spaceId, completed } },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to save session:", error);
    return jsonError("Could not save your session.", 500);
  }
}
