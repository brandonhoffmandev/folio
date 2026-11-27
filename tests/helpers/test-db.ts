import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { setTestDatabase, type Database } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { seed } from "@/lib/db/seed";

/**
 * A fresh in-memory Postgres (PGlite) per test file, with the real migrations
 * applied and the demo data seeded. The service code runs unchanged against it,
 * so constraints, cascades and RETURNING behave exactly as in production.
 */
export async function startTestDatabase(): Promise<{ db: Database; stop: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(import.meta.dirname, "../../drizzle") });
  const typed = db as unknown as Database;
  await seed(typed);
  setTestDatabase(typed);
  return {
    db: typed,
    stop: async () => {
      setTestDatabase(undefined);
      await client.close();
    },
  };
}
