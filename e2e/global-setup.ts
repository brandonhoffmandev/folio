import { execFileSync } from "node:child_process";

/** Fresh, known demo data before every run. */
export default function globalSetup() {
  execFileSync("npx", ["tsx", "scripts/db.ts", "reset", "--yes"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: process.env.E2E_DATABASE_URL, DATABASE_URL_UNPOOLED: "" },
  });
}
