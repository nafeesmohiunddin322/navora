/**
 * Applies db/schema.sql to the navora database as the app role.
 *
 *   npm run db:migrate
 *
 * The schema is written to be idempotent, so re-running it is harmless.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { pool, logDbTarget } from "../src/db.js";

const here = dirname(fileURLToPath(import.meta.url));

logDbTarget("db:migrate");

try {
  const sql = await readFile(join(here, "schema.sql"), "utf8");
  await pool.query(sql);

  const { rows } = await pool.query(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name`
  );

  console.log("\n  ✓ schema applied");
  console.log(`  ✓ tables now in public: ${rows.map((r) => r.table_name).join(", ") || "(none)"}\n`);
} catch (err) {
  if (err.code === "28P01") {
    console.error("\n  ✗ Password authentication failed. Run `npm run db:setup` first.\n");
  } else if (err.code === "3D000") {
    console.error("\n  ✗ Database does not exist. Run `npm run db:setup` first.\n");
  } else {
    console.error(`\n  ✗ ${err.code ?? "error"}: ${err.message}\n`);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
