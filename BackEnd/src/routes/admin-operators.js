import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";

/**
 * Admin management of operators (the bus companies, Bangladesh Railway,
 * airlines and launch companies), across every mode: /api/admin/operators.
 *
 * Deactivating an operator here is deliberately NOT the same switch as
 * deactivating one of its routes (see admin-bus.js) — an inactive operator
 * still owns its existing routes and bookings, it's just excluded from
 * "active routes" counts here and would need its own routes reactivated
 * separately to sell again. That mirrors the real distinction between "this
 * company stopped operating" and "this specific departure was pulled".
 */
export const adminOperatorsRouter = Router();

adminOperatorsRouter.use(requireAdmin);

const MODES = ["bus", "train", "air", "launch"];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const updateSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120).optional(),
  rating: z.coerce.number().min(0, "Rating must be 0-5").max(5, "Rating must be 0-5").optional(),
  color: z.string().trim().regex(HEX_COLOR, "Use a hex color like #12244A").optional(),
  active: z.boolean().optional(),
}).refine((d) => Object.keys(d).length > 0, { message: "Nothing to update" });

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    const named = issue.path.filter((p) => typeof p === "string");
    const key = named[named.length - 1] ?? "name";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const OPERATOR_SELECT = `
  SELECT o.id::text AS id,
         o.name,
         o.mode,
         o.rating::float AS rating,
         COALESCE(o.brand_color, '#12244A') AS color,
         o.is_active,
         (SELECT count(*) FROM routes r WHERE r.operator_id = o.id AND r.is_active)::int AS active_routes,
         (SELECT count(*) FROM bookings b
            JOIN trips  t ON t.id = b.trip_id
            JOIN routes r ON r.id = t.route_id
           WHERE r.operator_id = o.id AND b.status NOT IN ('cancelled', 'refunded'))::int AS total_bookings
    FROM operators o
`;

const toOperator = (row) => ({
  id: row.id,
  name: row.name,
  mode: row.mode,
  color: row.color,
  rating: row.rating ?? 0,
  active: row.is_active,
  activeRoutes: row.active_routes,
  totalBookings: row.total_bookings,
});

async function fetchOperator(id) {
  const { rows } = await query(`${OPERATOR_SELECT} WHERE o.id = $1`, [id]);
  return rows[0] ? toOperator(rows[0]) : null;
}

/* ── GET /api/admin/operators ───────────────────────────────────────────── */

adminOperatorsRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(`${OPERATOR_SELECT} ORDER BY o.mode, o.name`);
    res.json({ operators: rows.map(toOperator) });
  } catch (err) {
    next(err);
  }
});

/* ── PATCH /api/admin/operators/:id ─────────────────────────────────────── */
// { active } alone toggles the table's Activate/Deactivate button; any
// combination of name/rating/color is the edit form.

adminOperatorsRouter.patch("/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad operator id" });

  const parsed = updateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the operator details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  const sets = [];
  const values = [id];
  if (d.name !== undefined)   { values.push(d.name);   sets.push(`name = $${values.length}`); }
  if (d.rating !== undefined) { values.push(d.rating);  sets.push(`rating = $${values.length}`); }
  if (d.color !== undefined)  { values.push(d.color);   sets.push(`brand_color = $${values.length}`); }
  if (d.active !== undefined) { values.push(d.active);  sets.push(`is_active = $${values.length}`); }

  try {
    const { rowCount } = await query(
      `UPDATE operators SET ${sets.join(", ")} WHERE id = $1`, values
    );
    if (!rowCount) return res.status(404).json({ error: "Operator not found" });
    res.json({ operator: await fetchOperator(id) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({
        error: "Another operator already has that name for this mode",
        fields: { name: "That name is already taken" },
      });
    }
    next(err);
  }
});

/* ── DELETE /api/admin/operators/:id ────────────────────────────────────── */
// Removing an operator cascades to its routes, fare classes and any still-
// empty dated trips (ON DELETE CASCADE in the schema) — but never to a trip
// that already has a booking on it (ON DELETE RESTRICT), so this checks for
// bookings across every one of the operator's routes first and refuses if
// any exist, the same way a single route's own delete already does.

adminOperatorsRouter.delete("/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad operator id" });

  try {
    const existing = await query("SELECT name FROM operators WHERE id = $1", [id]);
    if (!existing.rows[0]) return res.status(404).json({ error: "Operator not found" });

    const booked = await query(
      `SELECT count(*)::int AS n
         FROM bookings b
         JOIN trips  t ON t.id = b.trip_id
         JOIN routes r ON r.id = t.route_id
        WHERE r.operator_id = $1`,
      [id]
    );
    const n = booked.rows[0].n;
    if (n > 0) {
      return res.status(409).json({
        error: `${existing.rows[0].name} has ${n} booking${n === 1 ? "" : "s"} on record across its routes, ` +
               "so it can't be deleted. Deactivate it to stop new sales instead.",
      });
    }

    // Its routes, their fare classes, and any still-empty trips go with it.
    await query("DELETE FROM operators WHERE id = $1", [id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export { MODES as OPERATOR_MODES };
