import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

type Holder = { db?: Database; override?: Database };
const scope = globalThis as unknown as { __folioDb?: Holder };
const holder: Holder = (scope.__folioDb ??= {});

/**
 * Lazily opens the connection on first use, so `next build` never needs a
 * database. The instance lives on globalThis to survive dev-server reloads.
 */
export function getDb(): Database {
  if (holder.override) return holder.override;
  if (!holder.db) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is not set. Copy .env.example to .env.local and start Postgres (docker compose up -d).",
      );
    }
    const client = postgres(url, {
      // Neon's pooled endpoint runs PgBouncer in transaction mode, which
      // doesn't support prepared statements.
      prepare: false,
      max: process.env.VERCEL ? 3 : 10,
      idle_timeout: 20,
    });
    holder.db = drizzle(client, { schema });
  }
  return holder.db;
}

/** Tests swap in an in-memory PGlite database through this hook. */
export function setTestDatabase(db: Database | undefined) {
  holder.override = db;
}

export { schema };
