/**
 * One-time bootstrap: creates the `navora` database and the `navora_app` login
 * role that the API uses day to day.
 *
 * This is the ONLY script that needs your PostgreSQL superuser password, which
 * it reads from PG_SUPERUSER_PASSWORD in BackEnd/.env. The API itself never
 * uses the superuser — it connects as navora_app.
 *
 *   npm run db:setup
 *
 * Safe to re-run: it skips whatever already exists.
 */
import "dotenv/config";
import pg from "pg";

const HOST = process.env.DB_HOST ?? "localhost";
const PORT = Number(process.env.DB_PORT ?? 5432);
const DB_NAME = process.env.DB_NAME ?? "navora";
const APP_USER = process.env.DB_USER ?? "navora_app";
const APP_PASSWORD = process.env.DB_PASSWORD;

const SUPER_USER = process.env.PG_SUPERUSER ?? "postgres";
const SUPER_PASSWORD = process.env.PG_SUPERUSER_PASSWORD;

function fail(msg) {
  console.error(`\n  ✗ ${msg}\n`);
  process.exit(1);
}

if (!SUPER_PASSWORD) fail("PG_SUPERUSER_PASSWORD is not set in BackEnd/.env");
if (!APP_PASSWORD) fail("DB_PASSWORD is not set in BackEnd/.env");

// CREATE ROLE / CREATE DATABASE are utility statements — PostgreSQL accepts no
// bind parameters in them, so both the identifiers and the password have to be
// escaped and inlined by hand.
const q = (id) => '"' + String(id).replace(/"/g, '""') + '"';
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";

const admin = new pg.Client({
  host: HOST,
  port: PORT,
  database: "postgres",
  user: SUPER_USER,
  password: SUPER_PASSWORD,
});

try {
  await admin.connect();
  console.log(`  → connected to ${HOST}:${PORT} as ${SUPER_USER}`);

  // 1. The application login role.
  const role = await admin.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [APP_USER]);
  if (role.rowCount === 0) {
    await admin.query(`CREATE ROLE ${q(APP_USER)} LOGIN PASSWORD ${lit(APP_PASSWORD)}`);
    console.log(`  ✓ created role ${APP_USER}`);
  } else {
    await admin.query(`ALTER ROLE ${q(APP_USER)} LOGIN PASSWORD ${lit(APP_PASSWORD)}`);
    console.log(`  ✓ role ${APP_USER} already existed — password synced with .env`);
  }

  // 2. The database, owned by that role.
  const db = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [DB_NAME]);
  if (db.rowCount === 0) {
    await admin.query(`CREATE DATABASE ${q(DB_NAME)} OWNER ${q(APP_USER)}`);
    console.log(`  ✓ created database ${DB_NAME} (owner: ${APP_USER})`);
  } else {
    console.log(`  ✓ database ${DB_NAME} already existed`);
  }
} catch (err) {
  if (err.code === "28P01") {
    fail(`Password authentication failed for "${SUPER_USER}". Check PG_SUPERUSER_PASSWORD in BackEnd/.env`);
  }
  if (err.code === "ECONNREFUSED") {
    fail(`Could not reach PostgreSQL at ${HOST}:${PORT}. Is the postgresql service running?`);
  }
  fail(`${err.code ?? "error"}: ${err.message}`);
} finally {
  await admin.end();
}

// 3. Make sure the app role can actually create tables in the new database.
const inDb = new pg.Client({
  host: HOST,
  port: PORT,
  database: DB_NAME,
  user: SUPER_USER,
  password: SUPER_PASSWORD,
});
try {
  await inDb.connect();
  await inDb.query(`GRANT ALL ON SCHEMA public TO ${q(APP_USER)}`);
  await inDb.query(`ALTER SCHEMA public OWNER TO ${q(APP_USER)}`);
  console.log(`  ✓ granted ${APP_USER} full rights on schema public`);
} catch (err) {
  fail(`${err.code ?? "error"}: ${err.message}`);
} finally {
  await inDb.end();
}

console.log("\n  Done. Next: npm run db:migrate\n");
