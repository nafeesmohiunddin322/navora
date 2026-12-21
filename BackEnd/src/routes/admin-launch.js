import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { localToday, duration } from "./bus.js";
import { CLASS_DEFS } from "./launch.js";

/**
 * Admin management of launch routes: /api/admin/launch/*
 *
 * Launch companies own their own vessels, the same way bus companies own
 * their own coaches — so this form asks for an operator (BIWTC, Sundarban
 * Launch, ...) and a vessel name (MV Kirtankhola-1), mirroring how
 * admin-bus.js looks up/creates its operator and admin-train.js stores the
 * vehicle name on the route itself.
 */
export const adminLaunchRouter = Router();

adminLaunchRouter.use(requireAdmin);

const CLASS_LABEL = Object.fromEntries(CLASS_DEFS.map((c) => [c.code, c.label]));
const CLASS_LABEL_BN = Object.fromEntries(CLASS_DEFS.map((c) => [c.code, c.labelBn]));
const CLASS_UNIT = Object.fromEntries(CLASS_DEFS.map((c) => [c.code, c.unitLabel]));
const CLASS_CODES = CLASS_DEFS.map((c) => c.code);
const PALETTE = ["#1565C0", "#2e7d32", "#B71C1C", "#6A1B9A", "#00695C", "#b45309", "#0e7490", "#4f46e5"];

const clean = (s) => s.trim().replace(/\s+/g, " ");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");

const routeSchema = z
  .object({
    operator: z.string().trim().min(2, "Operator is required").max(120).transform(clean),
    name: z.string().trim().min(2, "Vessel name is required").max(120).transform(clean),
    from: z.string().trim().min(2, "Origin ghat is required").max(80).transform(clean),
    to: z.string().trim().min(2, "Destination ghat is required").max(80).transform(clean),
    departure: hhmm,
    arrival: hhmm,
    operatingDays: z.string().trim().min(1, "Required").max(40).default("Daily"),
    classes: z.array(z.object({
      code: z.enum(CLASS_CODES, { errorMap: () => ({ message: "Unknown class" }) }),
      price: z.coerce.number({ invalid_type_error: "Enter a fare" })
        .positive("Fare must be more than ৳0").max(20000, "That fare looks too high"),
      capacity: z.coerce.number({ invalid_type_error: "Enter a capacity" })
        .int("Whole numbers only").positive("Capacity must be more than 0").max(500, "That capacity looks too high"),
      description: z.string().trim().max(300).default(""),
      amenities: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
    })).min(1, "Add at least one class"),
    active: z.boolean().default(true),
  })
  .refine((d) => d.from.toLowerCase() !== d.to.toLowerCase(),
          { message: "Destination must differ from origin", path: ["to"] })
  .refine((d) => d.departure !== d.arrival,
          { message: "Arrival can't be the same as departure", path: ["arrival"] })
  .refine((d) => new Set(d.classes.map((c) => c.code)).size === d.classes.length,
          { message: "The same class was added twice", path: ["classes"] });

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    const named = issue.path.filter((p) => typeof p === "string");
    const key = named[named.length - 1] ?? "operator";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/* ── Reading routes ─────────────────────────────────────────────────────── */

const ROUTE_SELECT = `
  SELECT r.id::text AS id,
         op.name AS operator,
         COALESCE(op.brand_color, '#12244A') AS color,
         COALESCE(r.vehicle_name, '') AS name,
         o.name AS "from", d.name AS "to",
         to_char(r.departure_time, 'HH24:MI') AS departure,
         to_char(r.arrival_time,   'HH24:MI') AS arrival,
         r.arrival_day_offset,
         r.operating_days,
         r.is_active,
         (
           SELECT json_agg(json_build_object(
                    'id', fc.id::text, 'code', fc.code, 'label', fc.label, 'labelBn', fc.label_bn,
                    'price', fc.price::float, 'capacity', fc.capacity,
                    'description', fc.description, 'amenities', fc.amenities
                  ) ORDER BY fc.id)
             FROM fare_classes fc WHERE fc.route_id = r.id
         ) AS classes,
         (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE t.route_id = r.id AND b.status NOT IN ('cancelled', 'refunded')
             AND t.travel_date >= $1::date)::int AS upcoming,
         (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE t.route_id = r.id)::int AS total
    FROM routes r
    JOIN operators op ON op.id = r.operator_id
    JOIN locations o  ON o.id  = r.origin_id
    JOIN locations d  ON d.id  = r.destination_id
   WHERE r.mode = 'launch'
`;

function toRoute(row) {
  return {
    id: row.id,
    operator: row.operator,
    color: row.color,
    name: row.name,
    from: row.from,
    to: row.to,
    departure: row.departure,
    arrival: row.arrival,
    overnight: row.arrival_day_offset > 0,
    duration: duration(row.departure, row.arrival, row.arrival_day_offset),
    operatingDays: row.operating_days,
    classes: (row.classes ?? []).map((c) => ({ ...c, unitLabel: CLASS_UNIT[c.code] ?? "per person" })),
    active: row.is_active,
    upcomingBookings: row.upcoming,
    totalBookings: row.total,
  };
}

async function fetchRoute(id) {
  const { rows } = await query(`${ROUTE_SELECT} AND r.id = $2`, [localToday(), id]);
  return rows[0] ? toRoute(rows[0]) : null;
}

/* ── Lookups shared by create and update ────────────────────────────────── */

async function ghatRow(db, name) {
  const found = await db.query(
    "SELECT id, name FROM locations WHERE kind = 'ghat' AND lower(name) = lower($1)", [name]
  );
  if (found.rows[0]) return found.rows[0];
  const ins = await db.query(
    "INSERT INTO locations (kind, name, city) VALUES ('ghat', $1, $1) RETURNING id, name", [name]
  );
  return ins.rows[0];
}

async function operatorRow(db, name) {
  const found = await db.query(
    "SELECT id, name FROM operators WHERE mode = 'launch' AND lower(name) = lower($1)", [name]
  );
  if (found.rows[0]) return found.rows[0];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ins = await db.query(
    "INSERT INTO operators (name, mode, brand_color) VALUES ($1, 'launch', $2) RETURNING id, name",
    [name, PALETTE[h % PALETTE.length]]
  );
  return ins.rows[0];
}

async function duplicateExists(db, operatorId, originId, destId, departure, exceptId = 0) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM routes
      WHERE mode = 'launch' AND operator_id = $1 AND origin_id = $2
        AND destination_id = $3 AND departure_time = $4 AND id <> $5`,
    [operatorId, originId, destId, departure, exceptId]
  );
  return rowCount > 0;
}

/* ── GET /api/admin/launch/options ──────────────────────────────────────── */

adminLaunchRouter.get("/options", async (_req, res, next) => {
  try {
    const [ops, ghats] = await Promise.all([
      query("SELECT name, COALESCE(brand_color, '#12244A') AS color FROM operators WHERE mode = 'launch' ORDER BY name"),
      query("SELECT name FROM locations WHERE kind = 'ghat' ORDER BY name"),
    ]);
    res.json({
      operators: ops.rows,
      ghats: ghats.rows.map((r) => r.name),
      classes: CLASS_DEFS,
    });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/admin/launch/routes ───────────────────────────────────────── */

adminLaunchRouter.get("/routes", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `${ROUTE_SELECT} ORDER BY o.name, d.name, r.departure_time`, [localToday()]
    );
    res.json({ routes: rows.map(toRoute) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/launch/routes ──────────────────────────────────────── */

adminLaunchRouter.post("/routes", async (req, res, next) => {
  const parsed = routeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the route details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const op = await operatorRow(client, d.operator);
    const origin = await ghatRow(client, d.from);
    const dest = await ghatRow(client, d.to);

    if (await duplicateExists(client, op.id, origin.id, dest.id, d.departure)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "That departure already exists",
        fields: { departure: `${op.name} already runs ${origin.name} → ${dest.name} at ${d.departure}` },
      });
    }

    const ins = await client.query(
      `INSERT INTO routes
         (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
          arrival_day_offset, operating_days, vehicle_name, is_active)
       VALUES ($1,'launch',$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id`,
      [
        op.id, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,   // lands after midnight
        d.operatingDays, d.name, d.active,
      ]
    );
    const routeId = ins.rows[0].id;

    for (const c of d.classes) {
      await client.query(
        `INSERT INTO fare_classes (route_id, code, label, label_bn, price, capacity, unit_label, description, amenities, refundable)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE)`,
        [routeId, c.code, CLASS_LABEL[c.code], CLASS_LABEL_BN[c.code], c.price, c.capacity, CLASS_UNIT[c.code], c.description, c.amenities]
      );
    }

    await client.query("COMMIT");
    res.status(201).json({ route: await fetchRoute(routeId) });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── PATCH /api/admin/launch/routes/:id ─────────────────────────────────── */
// Either { active } alone (the table's toggle) or the full route form.

adminLaunchRouter.patch("/routes/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad route id" });

  const body = req.body ?? {};
  if (Object.keys(body).length === 1 && typeof body.active === "boolean") {
    try {
      const { rowCount } = await query(
        "UPDATE routes SET is_active = $1 WHERE id = $2 AND mode = 'launch'", [body.active, id]
      );
      if (!rowCount) return res.status(404).json({ error: "Route not found" });
      return res.json({ route: await fetchRoute(id) });
    } catch (err) {
      return next(err);
    }
  }

  const parsed = routeSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the route details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const cur = await client.query(
      `SELECT operator_id, origin_id, destination_id FROM routes WHERE id = $1 AND mode = 'launch' FOR UPDATE`,
      [id]
    );
    if (!cur.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Route not found" });
    }

    const op = await operatorRow(client, d.operator);
    const origin = await ghatRow(client, d.from);
    const dest = await ghatRow(client, d.to);

    const booked = await client.query(
      "SELECT count(*)::int AS n FROM bookings b JOIN trips t ON t.id = b.trip_id WHERE t.route_id = $1",
      [id]
    );
    const identityChanged =
      String(op.id) !== String(cur.rows[0].operator_id) ||
      String(origin.id) !== String(cur.rows[0].origin_id) ||
      String(dest.id) !== String(cur.rows[0].destination_id);
    if (booked.rows[0].n > 0 && identityChanged) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "This route already has bookings, so its operator and ghats can't change. " +
               "Deactivate it and add a new route instead.",
      });
    }

    if (await duplicateExists(client, op.id, origin.id, dest.id, d.departure, id)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "That departure already exists",
        fields: { departure: `${op.name} already runs ${origin.name} → ${dest.name} at ${d.departure}` },
      });
    }

    // A smaller class capacity can't be allowed to strand units people have
    // already paid for on an upcoming departure.
    const wantedCapacity = new Map(d.classes.map((c) => [c.code, c.capacity]));
    const soldPerClass = await client.query(
      `SELECT fc.code, count(*)::int AS n
         FROM booking_seats bs
         JOIN fare_classes fc ON fc.id = bs.fare_class_id
         JOIN trips t ON t.id = bs.trip_id
        WHERE fc.route_id = $1 AND NOT bs.released AND t.travel_date >= $2::date
        GROUP BY fc.code`,
      [id, localToday()]
    );
    for (const row of soldPerClass.rows) {
      const newCap = wantedCapacity.get(row.code);
      if (newCap === undefined || newCap < row.n) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          error: `${CLASS_LABEL[row.code] ?? row.code} has ${row.n} unit${row.n === 1 ? "" : "s"} already booked on upcoming departures — capacity can't drop below that.`,
          fields: { classes: "Capacity would strand existing bookings" },
        });
      }
    }

    await client.query(
      `UPDATE routes
          SET operator_id = $2, origin_id = $3, destination_id = $4, departure_time = $5, arrival_time = $6,
              arrival_day_offset = $7, operating_days = $8, vehicle_name = $9, is_active = $10
        WHERE id = $1`,
      [
        id, op.id, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,
        d.operatingDays, d.name, d.active,
      ]
    );

    const existing = await client.query(
      "SELECT id, code FROM fare_classes WHERE route_id = $1", [id]
    );
    const wanted = new Map(d.classes.map((c) => [c.code, c]));
    const existingByCode = new Map(existing.rows.map((r) => [r.code, r]));

    for (const row of existing.rows) {
      if (!wanted.has(row.code)) {
        try {
          await client.query("DELETE FROM fare_classes WHERE id = $1", [row.id]);
        } catch (err) {
          if (err.code === "23503") {
            await client.query("ROLLBACK");
            return res.status(409).json({
              error: `${CLASS_LABEL[row.code] ?? row.code} has bookings on record and can't be removed. ` +
                     "Leave it in the form (you can still change its price) instead.",
            });
          }
          throw err;
        }
      }
    }
    for (const c of d.classes) {
      const found = existingByCode.get(c.code);
      if (found) {
        await client.query(
          "UPDATE fare_classes SET price = $2, capacity = $3, description = $4, amenities = $5 WHERE id = $1",
          [found.id, c.price, c.capacity, c.description, c.amenities]
        );
      } else {
        await client.query(
          `INSERT INTO fare_classes (route_id, code, label, label_bn, price, capacity, unit_label, description, amenities, refundable)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE)`,
          [id, c.code, CLASS_LABEL[c.code], CLASS_LABEL_BN[c.code], c.price, c.capacity, CLASS_UNIT[c.code], c.description, c.amenities]
        );
      }
    }

    await client.query("COMMIT");
    res.json({ route: await fetchRoute(id) });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── DELETE /api/admin/launch/routes/:id ────────────────────────────────── */

adminLaunchRouter.delete("/routes/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad route id" });

  try {
    const booked = await query(
      "SELECT count(*)::int AS n FROM bookings b JOIN trips t ON t.id = b.trip_id WHERE t.route_id = $1",
      [id]
    );
    const n = booked.rows[0].n;
    if (n > 0) {
      return res.status(409).json({
        error: `This route has ${n} booking${n === 1 ? "" : "s"} on record, so it can't be deleted. ` +
               "Set it to Inactive to stop new sales instead.",
      });
    }

    const { rowCount } = await query("DELETE FROM routes WHERE id = $1 AND mode = 'launch'", [id]);
    if (!rowCount) return res.status(404).json({ error: "Route not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
