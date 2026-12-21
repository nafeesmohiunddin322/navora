/**
 * Creates (or updates) the staff account the admin panel signs in with.
 *
 *   npm run db:seed:admin
 *
 * Credentials come from ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD in
 * BackEnd/.env, never from source code, and the password is stored only as a
 * bcrypt hash. Re-running is safe: if the password in .env is unchanged the hash
 * is left alone, so existing admin sessions aren't logged out for nothing.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool, describeDbTarget, logDbTarget } from "../src/db.js";

const name = (process.env.ADMIN_NAME ?? "Super Admin").trim();
const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";

const target = describeDbTarget();

if (!email || !password) {
  console.error("\n  ✗ Set ADMIN_EMAIL and ADMIN_PASSWORD in BackEnd/.env or your shell first.\n");
  await pool.end();
  process.exit(1);
}
if (!target.isLocal && password.length < 12) {
  console.error(
    `\n  ✗ Refusing to seed hosted database (${target.database} @ ${target.host}): ADMIN_PASSWORD must be at least 12 characters.\n`
  );
  await pool.end();
  process.exit(1);
}
if (password.length < 6) {
  console.error("\n  ✗ ADMIN_PASSWORD must be at least 6 characters.\n");
  await pool.end();
  process.exit(1);
}

logDbTarget("db:seed:admin");

try {
  const { rows } = await pool.query(
    "SELECT id, role, password_hash FROM users WHERE email = $1",
    [email]
  );
  const existing = rows[0];

  if (!existing) {
    const hash = await bcrypt.hash(password, 12);
    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')`,
      [name, email, hash]
    );
    console.log(`\n  ✓ created admin account ${email}\n`);
  } else {
    const same = await bcrypt.compare(password, existing.password_hash);
    if (same) {
      await pool.query(
        "UPDATE users SET full_name = $1, role = 'admin', is_active = TRUE WHERE id = $2",
        [name, existing.id]
      );
    } else {
      // A new password should end any session that was using the old one.
      const hash = await bcrypt.hash(password, 12);
      await pool.query(
        `UPDATE users
            SET full_name = $1, role = 'admin', is_active = TRUE,
                password_hash = $2, password_changed_at = now()
          WHERE id = $3`,
        [name, hash, existing.id]
      );
    }
    const note = existing.role === "admin" ? "" : " (promoted from traveller)";
    console.log(`\n  ✓ admin account ${email} is up to date${same ? "" : ", password changed"}${note}\n`);
  }
} catch (err) {
  console.error(`\n  ✗ ${err.code ?? "error"}: ${err.message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
