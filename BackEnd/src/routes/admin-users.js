import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";

/**
 * Admin management of traveller accounts: /api/admin/users.
 *
 * Deliberately scoped to role='user' — staff accounts are managed elsewhere
 * and should never show up in, or be reachable through, this list.
 *
 * Suspending a user here sets the same `users.is_active` flag that already
 * gates login (auth.js) and every authenticated request (middleware/auth.js
 * checks it fresh on each request), so it takes effect immediately: a
 * suspended traveller is signed out of their next request and can't log
 * back in, no separate token-revocation step needed.
 */
export const adminUsersRouter = Router();

adminUsersRouter.use(requireAdmin);

const USER_SELECT = `
  SELECT u.id::text AS id,
         u.full_name,
         u.email,
         u.phone,
         u.is_active,
         u.created_at,
         (SELECT count(*) FROM bookings b WHERE b.user_id = u.id)::int AS total_bookings
    FROM users u
   WHERE u.role = 'user'
`;

const toUser = (row) => ({
  id: row.id,
  name: row.full_name,
  email: row.email,
  phone: row.phone,
  active: row.is_active,
  joinDate: row.created_at,
  totalBookings: row.total_bookings,
});

async function fetchUser(id) {
  const { rows } = await query(`${USER_SELECT} AND u.id = $1`, [id]);
  return rows[0] ? toUser(rows[0]) : null;
}

/* ── GET /api/admin/users ───────────────────────────────────────────────── */

adminUsersRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(`${USER_SELECT} ORDER BY u.created_at DESC`);
    res.json({ users: rows.map(toUser) });
  } catch (err) {
    next(err);
  }
});

/* ── PATCH /api/admin/users/:id ─────────────────────────────────────────── */
// { active } toggles the table's Suspend/Reinstate button — the only edit
// this page offers. A traveller's name/email/phone are theirs to manage from
// their own Profile page, not the admin's to rewrite.

const patchSchema = z.object({ active: z.boolean() });

adminUsersRouter.patch("/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad user id" });

  const parsed = patchSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Expected { active: boolean }" });

  // An admin can't accidentally lock themselves — or another admin — out
  // through this traveller-only endpoint; role='user' already excludes
  // staff rows, but the explicit check keeps the intent obvious.
  try {
    const { rowCount } = await query(
      "UPDATE users SET is_active = $1 WHERE id = $2 AND role = 'user'",
      [parsed.data.active, id]
    );
    if (!rowCount) return res.status(404).json({ error: "User not found" });
    res.json({ user: await fetchUser(id) });
  } catch (err) {
    next(err);
  }
});
