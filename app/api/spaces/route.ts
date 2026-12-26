import { randomUUID } from "node:crypto";
import { ensureSchema, getPool, isDbConfigured } from "@/lib/db";
import { getCurrentUser } from "@/lib/server-auth";
import { isUniqueViolation, jsonError, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

const SPACE_COLORS = ["coral", "teal", "blue", "amber", "purple"] as const;

function mapSpace(row: Record<string, unknown>) {
  const color =
    typeof row.color === "string" &&
    (SPACE_COLORS as readonly string[]).includes(row.color)
      ? row.color
      : "coral";
  return {
    id: String(row.id),
    name: String(row.name),
    color,
    createdAt: Number(row.created_at),
  };
}

async function listSpaces(
  pool: NonNullable<ReturnType<typeof getPool>>,
  userId: number
) {
  let { rows } = await pool.query(
    `SELECT id, name, color, created_at
       FROM spaces
      WHERE user_id = $1
      ORDER BY created_at ASC, id ASC`,
    [userId]
  );

  if (rows.length === 0) {
    await pool.query(
      `INSERT INTO spaces (id, user_id, name, color, created_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [randomUUID(), userId, "General", "coral", Date.now()]
    );
    ({ rows } = await pool.query(
      `SELECT id, name, color, created_at
         FROM spaces
        WHERE user_id = $1
        ORDER BY created_at ASC, id ASC`,
      [userId]
    ));
  }

  return rows.map(mapSpace);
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

    const spaces = await listSpaces(pool, user.id);
    return Response.json({ spaces });
  } catch (error) {
    console.error("Failed to load spaces:", error);
    return jsonError("Could not load your spaces.", 500);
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

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return jsonError("Enter a space name.", 400);
    if (name.length > 30) {
      return jsonError("Space names can be up to 30 characters.", 400);
    }

    const duplicate = await pool.query(
      `SELECT 1 FROM spaces
        WHERE user_id = $1 AND LOWER(name) = LOWER($2)`,
      [user.id, name]
    );
    if (duplicate.rows.length > 0) {
      return jsonError("You already have a space with that name.", 400);
    }

    const countResult = await pool.query(
      "SELECT COUNT(*)::int AS count FROM spaces WHERE user_id = $1",
      [user.id]
    );
    const count = Number(countResult.rows[0]?.count ?? 0);
    const color = SPACE_COLORS[count % SPACE_COLORS.length];
    const id = randomUUID();
    const createdAt = Date.now();

    const { rows } = await pool.query(
      `INSERT INTO spaces (id, user_id, name, color, created_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, color, created_at`,
      [id, user.id, name, color, createdAt]
    );

    return Response.json({ space: mapSpace(rows[0]) }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return jsonError("You already have a space with that name.", 400);
    }
    console.error("Failed to create space:", error);
    return jsonError("Could not add your space.", 500);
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
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!id) return jsonError("Space not found.", 404);
    if (!name) return jsonError("Enter a space name.", 400);
    if (name.length > 30) {
      return jsonError("Space names can be up to 30 characters.", 400);
    }

    const duplicate = await pool.query(
      `SELECT 1 FROM spaces
        WHERE user_id = $1 AND LOWER(name) = LOWER($2) AND id <> $3`,
      [user.id, name, id]
    );
    if (duplicate.rows.length > 0) {
      return jsonError("You already have a space with that name.", 400);
    }

    const { rows } = await pool.query(
      `UPDATE spaces
          SET name = $1
        WHERE id = $2 AND user_id = $3
        RETURNING id, name, color, created_at`,
      [name, id, user.id]
    );
    if (rows.length === 0) return jsonError("Space not found.", 404);

    return Response.json({ space: mapSpace(rows[0]) });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return jsonError("You already have a space with that name.", 400);
    }
    console.error("Failed to rename space:", error);
    return jsonError("Could not rename your space.", 500);
  }
}
