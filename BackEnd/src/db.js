import pg from "pg";
import { config } from "./config.js";

// A single shared pool for the whole process. Every query in the app goes
// through here so connections are reused instead of opened per request.
export const pool = new pg.Pool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.name,
  user: config.db.user,
  password: config.db.password,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (err) => {
  console.error("[db] idle client error:", err.message);
});

export const query = (text, params) => pool.query(text, params);

/** Verifies the credentials in .env actually work, so failures surface at boot. */
export async function assertConnection() {
  const { rows } = await pool.query("SELECT current_database() AS db, current_user AS usr");
  return rows[0];
}
