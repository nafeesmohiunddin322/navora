import pg from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { config, isVercel } from "./config.js";

function isLocalHost(host) {
  const h = String(host ?? "").trim().toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]";
}

function parseConnectionMeta(connectionString) {
  try {
    const url = new URL(connectionString);
    return {
      host: url.hostname || "unknown",
      database: url.pathname.replace(/^\/+/, "") || "unknown",
      sslmode: (url.searchParams.get("sslmode") ?? "").toLowerCase(),
    };
  } catch {
    return { host: "unknown", database: "unknown", sslmode: "" };
  }
}

function buildPoolConfig() {
  const poolSizing = {
    max: isVercel ? 5 : 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: isVercel || config.db.connectionString ? 10_000 : 5_000,
  };

  if (config.db.connectionString) {
    const meta = parseConnectionMeta(config.db.connectionString);
    const useSsl =
      meta.sslmode === "disable"
        ? false
        : !isLocalHost(meta.host) || ["require", "verify-ca", "verify-full", "prefer"].includes(meta.sslmode);

    return {
      connectionString: config.db.connectionString,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      ...poolSizing,
    };
  }

  const useSsl = !isLocalHost(config.db.host);
  return {
    host: config.db.host,
    port: config.db.port,
    database: config.db.name,
    user: config.db.user,
    password: config.db.password,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    ...poolSizing,
  };
}

// A single shared pool for the whole process. Every query in the app goes
// through here so connections are reused instead of opened per request.
export const pool = new pg.Pool(buildPoolConfig());

// Cleanly drains idle connections when a Vercel Fluid Compute instance suspends.
attachDatabasePool(pool);

pool.on("error", (err) => {
  console.error("[db] idle client error:", err.message);
});

export const query = (text, params) => pool.query(text, params);

/**
 * Returns only the target database host, database name, and environment label
 * (never credentials) so migration and seed scripts can show where they run.
 */
export function describeDbTarget() {
  if (config.db.connectionString) {
    const meta = parseConnectionMeta(config.db.connectionString);
    const hosted = !isLocalHost(meta.host);
    const environment =
      process.env.VERCEL_ENV ||
      process.env.NODE_ENV ||
      (hosted ? "hosted (DATABASE_URL)" : "local (DATABASE_URL)");
    return { host: meta.host, database: meta.database, environment, isLocal: !hosted };
  }

  const hosted = !isLocalHost(config.db.host);
  const environment =
    process.env.VERCEL_ENV ||
    process.env.NODE_ENV ||
    (hosted ? "hosted" : "local");
  return { host: config.db.host, database: config.db.name, environment, isLocal: !hosted };
}

export function logDbTarget(scriptName) {
  const { host, database, environment } = describeDbTarget();
  const prefix = scriptName ? `[${scriptName}] ` : "";
  console.log(`\n  → ${prefix}database: ${database} @ ${host} (env: ${environment})`);
}

/** Verifies the credentials in .env actually work, so failures surface at boot. */
export async function assertConnection() {
  const { rows } = await pool.query("SELECT current_database() AS db, current_user AS usr");
  return rows[0];
}
