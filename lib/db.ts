import { Pool } from "pg";

const globalForDb = globalThis as unknown as { pomodoroPool?: Pool };

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!globalForDb.pomodoroPool) {
    globalForDb.pomodoroPool = new Pool({ connectionString, max: 5 });
  }
  return globalForDb.pomodoroPool;
}

let schemaReady: Promise<void> | null = null;

export async function ensureSchema(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return false;

  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          email TEXT,
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await pool.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT
      `);
      await pool.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS public_id TEXT
      `);
      await pool.query(`
        UPDATE users
           SET public_id = gen_random_uuid()::text
         WHERE public_id IS NULL
      `);
      await pool.query(`
        ALTER TABLE users
          ALTER COLUMN public_id SET DEFAULT gen_random_uuid()::text
      `);
      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS users_public_id_idx
        ON users (public_id)
      `);
      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx
        ON users (LOWER(email))
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS auth_sessions (
          token_hash TEXT PRIMARY KEY,
          session_id TEXT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at BIGINT NOT NULL,
          user_agent TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await pool.query(`
        ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS session_id TEXT
      `);
      await pool.query(`
        ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS user_agent TEXT
      `);
      await pool.query(`
        ALTER TABLE auth_sessions
          ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      `);
      await pool.query(`
        ALTER TABLE auth_sessions
          ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      `);
      await pool.query(`
        UPDATE auth_sessions
           SET session_id = gen_random_uuid()::text
         WHERE session_id IS NULL
      `);
      await pool.query(`
        ALTER TABLE auth_sessions
          ALTER COLUMN session_id SET DEFAULT gen_random_uuid()::text
      `);
      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS auth_sessions_session_id_idx
        ON auth_sessions (session_id)
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS spaces (
          id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          color TEXT NOT NULL DEFAULT 'coral',
          created_at BIGINT NOT NULL
        )
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS spaces_user_created_idx
        ON spaces (user_id, created_at ASC)
      `);
      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS spaces_user_name_lower_idx
        ON spaces (user_id, LOWER(name))
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          completed BOOLEAN NOT NULL DEFAULT FALSE,
          created_at BIGINT NOT NULL
        )
      `);
      await pool.query(`
        ALTER TABLE tasks
          ADD COLUMN IF NOT EXISTS space_id TEXT REFERENCES spaces(id) ON DELETE SET NULL
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS tasks_user_created_idx
        ON tasks (user_id, created_at DESC)
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS tasks_space_idx
        ON tasks (space_id)
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS focus_sessions (
          id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          minutes INTEGER NOT NULL,
          completed_at BIGINT NOT NULL,
          task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
          completed BOOLEAN NOT NULL DEFAULT TRUE
        )
      `);
      await pool.query(`
        ALTER TABLE focus_sessions
          ADD COLUMN IF NOT EXISTS completed BOOLEAN NOT NULL DEFAULT TRUE
      `);
      await pool.query(`
        ALTER TABLE focus_sessions
          ADD COLUMN IF NOT EXISTS task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL
      `);
      await pool.query(`
        ALTER TABLE focus_sessions
          ADD COLUMN IF NOT EXISTS space_id TEXT REFERENCES spaces(id) ON DELETE SET NULL
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS focus_sessions_user_completed_idx
        ON focus_sessions (user_id, completed_at DESC)
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS focus_sessions_task_idx
        ON focus_sessions (task_id)
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS focus_sessions_space_idx
        ON focus_sessions (space_id)
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS auth_sessions_user_idx
        ON auth_sessions (user_id)
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS rate_limits (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          reset_at BIGINT NOT NULL
        )
      `);
      await pool.query(`
        INSERT INTO spaces (id, user_id, name, color, created_at)
        SELECT gen_random_uuid()::text,
               u.id,
               'General',
               'coral',
               (EXTRACT(EPOCH FROM NOW()) * 1000)::bigint
          FROM users u
         WHERE (EXISTS (SELECT 1 FROM tasks t WHERE t.user_id = u.id)
             OR EXISTS (SELECT 1 FROM focus_sessions f WHERE f.user_id = u.id))
           AND NOT EXISTS (SELECT 1 FROM spaces s WHERE s.user_id = u.id)
      `);
      await pool.query(`
        UPDATE tasks t
           SET space_id = s.id
          FROM (
            SELECT DISTINCT ON (user_id) id, user_id
              FROM spaces
             ORDER BY user_id, (name = 'General') DESC, created_at ASC
          ) s
         WHERE t.space_id IS NULL
           AND t.user_id = s.user_id
      `);
      await pool.query(`
        UPDATE focus_sessions f
           SET space_id = COALESCE(
             (SELECT t.space_id
                FROM tasks t
               WHERE t.id = f.task_id AND t.user_id = f.user_id),
             (SELECT s.id
                FROM spaces s
               WHERE s.user_id = f.user_id
               ORDER BY (s.name = 'General') DESC, s.created_at ASC
               LIMIT 1)
           )
         WHERE f.space_id IS NULL
      `);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }

  await schemaReady;
  return true;
}
