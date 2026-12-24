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
        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          completed BOOLEAN NOT NULL DEFAULT FALSE,
          created_at BIGINT NOT NULL
        )
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS tasks_user_created_idx
        ON tasks (user_id, created_at DESC)
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS focus_sessions (
          id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          minutes INTEGER NOT NULL,
          completed_at BIGINT NOT NULL,
          task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL
        )
      `);
      await pool.query(`
        ALTER TABLE focus_sessions
          ADD COLUMN IF NOT EXISTS task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL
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
        CREATE INDEX IF NOT EXISTS auth_sessions_user_idx
        ON auth_sessions (user_id)
      `);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }

  await schemaReady;
  return true;
}
