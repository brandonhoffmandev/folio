/**
 * Database chores: `tsx scripts/db.ts <migrate|seed|reset>`.
 * Loads .env.local / .env if present, so local runs need no extra setup.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../lib/db/schema";
import { seed, wipe } from "../lib/db/seed";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const command = process.argv[2];
// Migrations need a direct connection; Neon's pooler doesn't handle DDL well.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. See .env.example.");
  process.exit(1);
}

const client = postgres(url, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema });

async function main() {
  switch (command) {
    case "migrate":
      await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
      console.log("✓ migrations applied");
      break;
    case "seed":
      await seed(db);
      console.log("✓ demo data present");
      break;
    case "reset":
      if (!process.argv.includes("--yes")) {
        console.error("This deletes every user and document. Re-run with --yes to confirm.");
        process.exitCode = 1;
        return;
      }
      await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
      await wipe(db);
      await seed(db);
      console.log("✓ database wiped and re-seeded");
      break;
    default:
      console.error("Usage: tsx scripts/db.ts <migrate|seed|reset --yes>");
      process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => client.end());
