import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { localToday, duration } from "./bus.js";
import { poolFor, capacityOf } from "./train.js";

/**
 * Admin management of train routes and schedules: /api/admin/train/*.
 *
 * Bangladesh Railway is a single national operator (unlike bus, where every
 * company is its own operator row) — passengers tell trains apart by name
 * ("Subarna Express") and number ("701/702"), which live on the route itself
 * (routes.vehicle_name / vehicle_number), not on a per-train operator. So
 * this form never asks for an operator; it looks up (or creates once) the
 * sole mode='train' operator row itself.
 */
export const adminTrainRouter = Router();

adminTrainRouter.use(requireAdmin);

const TRAIN_OPERATOR_NAME = "Bangladesh Railway";

// The only five fare classes train.js's seat/berth pool logic knows how to
// build a map for — see SEAT_POOL / BERTH_POOL there. Keeping this list here
// too means a bogus code is rejected at the form, not at booking time.
const CLASS_DEFS = [
  { code: "shovon",       label: "Shovon" },
  { code: "snigdha",      label: "Snigdha" },
  { code: "ac_chair",     label: "AC Chair" },
  { code: "ac_berth",     label: "AC Berth" },
  { code: "first_class",  label: "1st Class" },
];
const CLASS_LABEL = Object.fromEntries(CLASS_DEFS.map((c) => [c.code, c.label]));
const CLASS_CODES = CLASS_DEFS.map((c) => c.code);

const clean = (s) => s.trim().replace(/\s+/g, " ");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");

const routeSchema = z
  .object({
    name: z.string().trim().min(2, "Train name is required").max(120).transform(clean),
    number: z.string().trim().min(1, "Train number is required").max(40).transform(clean),
    from: z.string().trim().min(2, "Origin station is required").max(80).transform(clean),
    to: z.string().trim().min(2, "Destination station is required").max(80).transform(clean),
    departure: hhmm,
    arrival: hhmm,
    operatingDays: z.string().trim().min(1, "Required").max(40).default("Daily"),
    classes: z.array(z.object({
      code: z.enum(CLASS_CODES, { errorMap: () => ({ message: "Unknown class" }) }),
      price: z.coerce.number({ invalid_type_error: "Enter a fare" })
        .positive("Fare must be more than ৳0").max(20000, "That fare looks too high"),
    })).min(1, "Add at least one fare class"),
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
    const key = named[named.length - 1] ?? "name";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/* ── Reading routes ─────────────────────────────────────────────────────── */

const ROUTE_SELECT = `
  SELECT r.id::text AS id,
         COALESCE(r.vehicle_name, '')   AS name,
         COALESCE(r.vehicle_number, '') AS number,
         o.name AS "from",
         d.name AS "to",
         to_char(r.departure_time, 'HH24:MI') AS departure,
         to_char(r.arrival_time,   'HH24:MI') AS arrival,
         r.arrival_day_offset,
         r.operating_days,
         r.is_active,
         (
           SELECT json_agg(json_build_object(
                    'id', fc.id::text, 'code', fc.code, 'label', fc.label, 'price', fc.price::float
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
   WHERE r.mode = 'train'
`;

function toRoute(row) {
  return {
    id: row.id,
    name: row.name,
    number: row.number,
    from: row.from,
    to: row.to,
    departure: row.departure,
    arrival: row.arrival,
    overnight: row.arrival_day_offset > 0,
    duration: duration(row.departure, row.arrival, row.arrival_day_offset),
    operatingDays: row.operating_days,
    classes: row.classes ?? [],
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

async function stationRow(db, name) {
  const found = await db.query(
    "SELECT id, name FROM locations WHERE kind = 'station' AND lower(name) = lower($1)", [name]
  );
  if (found.rows[0]) return found.rows[0];
  const ins = await db.query(
    "INSERT INTO locations (kind, name, city) VALUES ('station', $1, $1) RETURNING id, name", [name]
  );
  return ins.rows[0];
}

async function trainOperatorId(db) {
  const found = await db.query("SELECT id FROM operators WHERE mode = 'train' LIMIT 1");
  if (found.rows[0]) return found.rows[0].id;
  const ins = await db.query(
    "INSERT INTO operators (name, mode, rating) VALUES ($1, 'train', 4.4) RETURNING id",
    [TRAIN_OPERATOR_NAME]
  );
  return ins.rows[0].id;
}

async function duplicateExists(db, originId, destId, departure, exceptId = 0) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM routes
      WHERE mode = 'train' AND origin_id = $1 AND destination_id = $2
        AND departure_time = $3 AND id <> $4`,
    [originId, destId, departure, exceptId]
  );
  return rowCount > 0;
}

/* ── GET /api/admin/train/options ───────────────────────────────────────── */
// Suggestions for the add-route form: known stations, and the fixed list of
// fare classes the seat-map generator (train.js) actually understands.

adminTrainRouter.get("/options", async (_req, res, next) => {
  try {
    const stations = await query(
      "SELECT name FROM locations WHERE kind = 'station' ORDER BY name"
    );
    res.json({
      stations: stations.rows.map((r) => r.name),
      classes: CLASS_DEFS,
    });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/admin/train/routes ────────────────────────────────────────── */

adminTrainRouter.get("/routes", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `${ROUTE_SELECT} ORDER BY o.name, d.name, r.departure_time`, [localToday()]
    );
    res.json({ routes: rows.map(toRoute) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/train/routes ───────────────────────────────────────── */

adminTrainRouter.post("/routes", async (req, res, next) => {
  const parsed = routeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the route details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const operatorId = await trainOperatorId(client);
    const origin = await stationRow(client, d.from);
    const dest = await stationRow(client, d.to);

    if (await duplicateExists(client, origin.id, dest.id, d.departure)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "That departure already exists",
        fields: { departure: `A train already runs ${origin.name} → ${dest.name} at ${d.departure}` },
      });
    }

    const ins = await client.query(
      `INSERT INTO routes
         (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
          arrival_day_offset, operating_days, vehicle_name, vehicle_number, is_active)
       VALUES ($1,'train',$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id`,
      [
        operatorId, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,   // lands after midnight
        d.operatingDays, d.name, d.number, d.active,
      ]
    );
    const routeId = ins.rows[0].id;

    for (const c of d.classes) {
      await client.query(
        `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, refundable)
         VALUES ($1,$2,$3,$4,$5,'per person',TRUE)`,
        [routeId, c.code, CLASS_LABEL[c.code], c.price, capacityOf(poolFor(c.code))]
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

/* ── PATCH /api/admin/train/routes/:id ──────────────────────────────────── */
// Either { active } alone (the table's toggle) or the full route form.

adminTrainRouter.patch("/routes/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad route id" });

  const body = req.body ?? {};
  if (Object.keys(body).length === 1 && typeof body.active === "boolean") {
    try {
      const { rowCount } = await query(
        "UPDATE routes SET is_active = $1 WHERE id = $2 AND mode = 'train'", [body.active, id]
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
      `SELECT origin_id, destination_id FROM routes WHERE id = $1 AND mode = 'train' FOR UPDATE`,
      [id]
    );
    if (!cur.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Route not found" });
    }

    const origin = await stationRow(client, d.from);
    const dest = await stationRow(client, d.to);

    if (await duplicateExists(client, origin.id, dest.id, d.departure, id)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "That departure already exists",
        fields: { departure: `A train already runs ${origin.name} → ${dest.name} at ${d.departure}` },
      });
    }

    await client.query(
      `UPDATE routes
          SET origin_id = $2, destination_id = $3, departure_time = $4, arrival_time = $5,
              arrival_day_offset = $6, operating_days = $7, vehicle_name = $8, vehicle_number = $9,
              is_active = $10
        WHERE id = $1`,
      [
        id, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,
        d.operatingDays, d.name, d.number, d.active,
      ]
    );

    // Reconcile fare classes: update prices for classes kept, insert new
    // ones, and try to drop ones removed from the form. A class that's been
    // sold (booking_seats references it) can't be dropped — fare_classes'
    // own ON DELETE RESTRICT stops that, and it's reported back clearly
    // rather than as a raw constraint error.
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
        await client.query("UPDATE fare_classes SET price = $2, label = $3 WHERE id = $1",
          [found.id, c.price, CLASS_LABEL[c.code]]);
      } else {
        await client.query(
          `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, refundable)
           VALUES ($1,$2,$3,$4,$5,'per person',TRUE)`,
          [id, c.code, CLASS_LABEL[c.code], c.price, capacityOf(poolFor(c.code))]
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

/* ── DELETE /api/admin/train/routes/:id ─────────────────────────────────── */

adminTrainRouter.delete("/routes/:id", async (req, res, next) => {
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
        error: `This train has ${n} booking${n === 1 ? "" : "s"} on record, so it can't be deleted. ` +
               "Set it to Inactive to stop new sales instead.",
      });
    }

    const { rowCount } = await query("DELETE FROM routes WHERE id = $1 AND mode = 'train'", [id]);
    if (!rowCount) return res.status(404).json({ error: "Route not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
