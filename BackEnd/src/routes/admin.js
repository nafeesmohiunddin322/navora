import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "../db.js";
import { signToken, requireAdmin } from "../middleware/auth.js";

export const adminRouter = Router();

// A real bcrypt hash of a random string, compared against when the email isn't
// an admin. It makes a miss cost the same ~250ms as a hit, so response timing
// doesn't reveal which emails are staff accounts.
const DUMMY_HASH = "$2a$12$pK9TS0zajUKx4yUdlxCvQes71BUjL4/9CGnQksN1y9Dba80AG4w6a";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Admin email is required").email("Enter a valid email").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

const publicAdmin = (row) => ({
  id: String(row.id),
  fullName: row.full_name,
  email: row.email,
  phone: row.phone ?? null,
  role: row.role,
});

/* ── POST /api/admin/login ──────────────────────────────────────────────── */

adminRouter.post("/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    const fields = {};
    for (const i of parsed.error.issues) {
      const key = i.path[0] === "password" ? "pw" : i.path[0];
      if (key && !fields[key]) fields[key] = i.message;
    }
    return res.status(400).json({ error: "Validation failed", fields });
  }
  const { email, password } = parsed.data;

  try {
    const { rows } = await query(
      "SELECT id, full_name, email, phone, role, is_active, password_hash FROM users WHERE email = $1",
      [email]
    );
    const user = rows[0];
    const isAdmin = user?.role === "admin";

    // An admin row with no password (only possible if a staff email was ever
    // linked through Google) falls through to the dummy hash and fails like
    // any other wrong password, instead of crashing bcrypt on NULL.
    const ok = await bcrypt.compare(password, (isAdmin && user.password_hash) || DUMMY_HASH)
      && Boolean(isAdmin && user.password_hash);

    // One message for every failure — unknown email, a traveller's email, or a
    // wrong password — so the form can't be used to discover staff accounts.
    if (!isAdmin || !ok) {
      return res.status(401).json({ error: "Incorrect admin email or password" });
    }
    if (!user.is_active) {
      return res.status(403).json({ error: "This admin account has been deactivated" });
    }

    await query("UPDATE users SET last_login_at = now() WHERE id = $1", [user.id]);
    res.json({ token: signToken(user), admin: publicAdmin(user) });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/admin/me ──────────────────────────────────────────────────── */
// Lets the panel restore a session after a refresh, and fails the moment the
// account loses its admin role.

adminRouter.get("/me", requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await query(
      "SELECT id, full_name, email, phone, role FROM users WHERE id = $1",
      [req.auth.sub]
    );
    if (!rows[0]) return res.status(404).json({ error: "Account no longer exists" });
    res.json({ admin: publicAdmin(rows[0]) });
  } catch (err) {
    next(err);
  }
});
