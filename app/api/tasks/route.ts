import { randomUUID } from "node:crypto";
import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { getCurrentUser } from "@/lib/server-auth";
import { jsonError, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

function mapTask(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    completed: Boolean(row.completed),
    createdAt: Number(row.created_at),
    spaceId: row.space_id ? String(row.space_id) : null,
  };
}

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
      `SELECT id, title, completed, created_at, space_id
         FROM tasks
        WHERE user_id = $1
        ORDER BY created_at DESC`,
      [user.id]
    );

    return Response.json({ tasks: rows.map(mapTask) });
  } catch (error) {
    console.error("Failed to load tasks:", error);
    return jsonError("Could not load your tasks.", 500);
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

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) return jsonError("Enter a task name.", 400);
    if (title.length > 120) {
      return jsonError("Task names can be up to 120 characters.", 400);
    }

    let spaceId = typeof body.spaceId === "string" ? body.spaceId.trim() : "";
    if (spaceId) {
      const space = await pool.query(
        "SELECT 1 FROM spaces WHERE id = $1 AND user_id = $2",
        [spaceId, user.id]
      );
      if (space.rows.length === 0) {
        return jsonError("That space no longer exists.", 400);
      }
    } else {
      const existing = await pool.query(
        `SELECT id FROM spaces
          WHERE user_id = $1
          ORDER BY (name = 'General') DESC, created_at ASC
          LIMIT 1`,
        [user.id]
      );
      if (existing.rows[0]) {
        spaceId = String(existing.rows[0].id);
      } else {
        spaceId = randomUUID();
        await pool.query(
          `INSERT INTO spaces (id, user_id, name, color, created_at)
           VALUES ($1, $2, 'General', 'coral', $3)
           ON CONFLICT DO NOTHING`,
          [spaceId, user.id, Date.now()]
        );
        const fallback = await pool.query(
          `SELECT id FROM spaces
            WHERE user_id = $1
            ORDER BY (name = 'General') DESC, created_at ASC
            LIMIT 1`,
          [user.id]
        );
        spaceId = fallback.rows[0] ? String(fallback.rows[0].id) : spaceId;
      }
    }

    const id = randomUUID();
    const createdAt = Date.now();
    await pool.query(
      `INSERT INTO tasks (id, user_id, title, completed, created_at, space_id)
       VALUES ($1, $2, $3, FALSE, $4, $5)`,
      [id, user.id, title, createdAt, spaceId]
    );

    return Response.json(
      { task: { id, title, completed: false, createdAt, spaceId } },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create task:", error);
    return jsonError("Could not add your task.", 500);
  }
}

export async function PATCH(request: Request) {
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

    const id = typeof body.id === "string" ? body.id : "";
    const hasCompleted = typeof body.completed === "boolean";
    const requestedSpaceId =
      typeof body.spaceId === "string" ? body.spaceId.trim() : "";
    const hasSpace = requestedSpaceId !== "";
    if (!id || (!hasCompleted && !hasSpace)) {
      return jsonError("Invalid task update.", 400);
    }

    let spaceId: string | null = null;
    if (hasSpace) {
      spaceId = requestedSpaceId;
      const space = await pool.query(
        "SELECT 1 FROM spaces WHERE id = $1 AND user_id = $2",
        [spaceId, user.id]
      );
      if (space.rows.length === 0) {
        return jsonError("That space no longer exists.", 400);
      }
    }

    const { rows } = await pool.query(
      `UPDATE tasks
          SET completed = COALESCE($1::boolean, completed),
              space_id = COALESCE($2::text, space_id)
        WHERE id = $3 AND user_id = $4
        RETURNING id, title, completed, created_at, space_id`,
      [hasCompleted ? body.completed : null, spaceId, id, user.id]
    );
    if (!rows[0]) return jsonError("Task not found.", 404);

    return Response.json({ task: mapTask(rows[0]) });
  } catch (error) {
    console.error("Failed to update task:", error);
    return jsonError("Could not update your task.", 500);
  }
}
