import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { localToday, duration } from "./bus.js";

/**
 * Admin management of bus routes: /api/admin/bus/*
 *
 * Nothing here touches passenger search directly. Search reads `routes` where
 * `is_active` is true and materialises dated trips on demand, so a route added
 * or re-activated here is bookable the moment this request commits.
 */
export const adminBusRouter = Router();

adminBusRouter.use(requireAdmin);

const BUS_TYPES = ["AC", "Non-AC", "AC Sleeper", "Semi-Sleeper"];
const FARE_CODE = { "AC": "ac", "Non-AC": "non_ac", "AC Sleeper": "ac_sleeper", "Semi-Sleeper": "semi_sleeper" };
const LAYOUT_COLS = { "2+2": ["A", "B", "C", "D"], "2+1": ["A", "B", "C"] };
const AMENITIES = ["WiFi", "Charging", "AC", "Snacks"];
const PALETTE = ["#15803d", "#1d4ed8", "#7c3aed", "#b45309", "#be123c", "#0e7490", "#ea580c", "#0369a1", "#4f46e5", "#0f766e"];

/* ── Validation ─────────────────────────────────────────────────────────── */

const clean = (s) => s.trim().replace(/\s+/g, " ");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");
const stopList = z
  .array(z.string().trim().min(2, "Each stop needs a name").max(120))
  .max(12, "At most 12 stops");

const routeSchema = z
  .object({
    operator: z.string().trim().min(2, "Operator is required").max(120).transform(clean),
    from: z.string().trim().min(2, "Origin city is required").max(80).transform(clean),
    to: z.string().trim().min(2, "Destination city is required").max(80).transform(clean),
    departure: hhmm,
    arrival: hhmm,
    type: z.enum(BUS_TYPES, { errorMap: () => ({ message: "Choose a bus type" }) }),
    price: z.coerce.number({ invalid_type_error: "Enter a fare" })
      .positive("Fare must be more than ৳0").max(20000, "That fare looks too high"),
    layout: z.enum(["2+2", "2+1"], { errorMap: () => ({ message: "Choose a seat layout" }) }),
    rows: z.coerce.number().int("Whole rows only").min(4, "At least 4 rows").max(15, "At most 15 rows"),
    amenities: z.array(z.enum(AMENITIES)).default([]),
    express: z.boolean().default(false),
    boardingPoints: stopList.default([]),
    droppingPoints: stopList.default([]),
    active: z.boolean().default(true),
  })
  .refine((d) => d.from.toLowerCase() !== d.to.toLowerCase(),
          { message: "Destination must differ from origin", path: ["to"] })
  .refine((d) => d.departure !== d.arrival,
          { message: "Arrival can't be the same as departure", path: ["arrival"] });

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    const named = issue.path.filter((p) => typeof p === "string");
    const key = named[named.length - 1];
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

/* ── Reading routes ─────────────────────────────────────────────────────── */

const ROUTE_SELECT = `
  SELECT r.id::text AS id,
         op.name AS operator,
         COALESCE(op.brand_color, '#12244A') AS color,
         o.name AS "from",
         d.name AS "to",
         to_char(r.departure_time, 'HH24:MI') AS departure,
         to_char(r.arrival_time,   'HH24:MI') AS arrival,
         r.arrival_day_offset,
         fc.label AS type,
         fc.price::float AS price,
         fc.capacity,
         r.seat_layout,
         r.amenities, r.express,
         r.boarding_points, r.dropping_points,
         r.is_active,
         (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE t.route_id = r.id AND b.status NOT IN ('cancelled', 'refunded')
             AND t.travel_date >= $1::date)::int AS upcoming,
         (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE t.route_id = r.id)::int AS total
    FROM routes r
    JOIN operators    op ON op.id = r.operator_id
    JOIN locations    o  ON o.id  = r.origin_id
    JOIN locations    d  ON d.id  = r.destination_id
    JOIN fare_classes fc ON fc.route_id = r.id
   WHERE r.mode = 'bus'`;

function toRoute(row) {
  const cols = row.seat_layout?.cols ?? LAYOUT_COLS["2+2"];
  return {
    id: row.id,
    operator: row.operator,
    color: row.color,
    from: row.from,
    to: row.to,
    departure: row.departure,
    arrival: row.arrival,
    overnight: row.arrival_day_offset > 0,
    duration: duration(row.departure, row.arrival, row.arrival_day_offset),
    type: row.type,
    price: row.price,
    capacity: row.capacity,
    layout: cols.length === 3 ? "2+1" : "2+2",
    rows: row.seat_layout?.rows ?? Math.round(row.capacity / cols.length),
    amenities: row.amenities ?? [],
    express: row.express,
    boardingPoints: row.boarding_points ?? [],
    droppingPoints: row.dropping_points ?? [],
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

// Cities and operators are matched case-insensitively so "dhaka" reuses the
// existing "Dhaka" row instead of creating a near-duplicate in search.
async function cityRow(db, name) {
  const found = await db.query(
    "SELECT id, name FROM locations WHERE kind = 'city' AND lower(name) = lower($1)", [name]
  );
  if (found.rows[0]) return found.rows[0];
  const ins = await db.query(
    "INSERT INTO locations (kind, name, city) VALUES ('city', $1, $1) RETURNING id, name", [name]
  );
  return ins.rows[0];
}

async function operatorRow(db, name) {
  const found = await db.query(
    "SELECT id, name FROM operators WHERE mode = 'bus' AND lower(name) = lower($1)", [name]
  );
  if (found.rows[0]) return found.rows[0];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ins = await db.query(
    "INSERT INTO operators (name, mode, brand_color) VALUES ($1, 'bus', $2) RETURNING id, name",
    [name, PALETTE[h % PALETTE.length]]
  );
  return ins.rows[0];
}

/**
 * A route with no stops can't be booked — the booking form requires a boarding
 * and dropping point. So an empty list falls back to the stops other routes
 * already use in that city, and failing that, the city's bus terminal.
 */
async function stopsOrDefault(db, list, city) {
  const given = [...new Set(list)];
  if (given.length) return given;
  const { rows } = await db.query(
    `SELECT s FROM (
       SELECT unnest(boarding_points) AS s FROM routes WHERE mode = 'bus' AND origin_id = $1
       UNION
       SELECT unnest(dropping_points) FROM routes WHERE mode = 'bus' AND destination_id = $1
     ) x ORDER BY s`,
    [city.id]
  );
  return rows.length ? rows.map((r) => r.s) : [`${city.name} Bus Terminal`];
}

async function duplicateExists(db, operatorId, originId, destId, departure, exceptId = 0) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM routes
      WHERE mode = 'bus' AND operator_id = $1 AND origin_id = $2
        AND destination_id = $3 AND departure_time = $4 AND id <> $5`,
    [operatorId, originId, destId, departure, exceptId]
  );
  return rowCount > 0;
}

const validLabels = (rows, cols) => {
  const out = [];
  for (let r = 1; r <= rows; r++) for (const c of cols) out.push(`${r}${c}`);
  return out;
};

/* ── GET /api/admin/bus/options ─────────────────────────────────────────── */
// Suggestions for the add-route form: known operators, cities and stops.

adminBusRouter.get("/options", async (_req, res, next) => {
  try {
    const [ops, cities, stops] = await Promise.all([
      query("SELECT name, COALESCE(brand_color, '#12244A') AS color FROM operators WHERE mode = 'bus' ORDER BY name"),
      query("SELECT name FROM locations WHERE kind = 'city' ORDER BY name"),
      query(
        `SELECT city, s FROM (
           SELECT l.name AS city, unnest(r.boarding_points) AS s
             FROM routes r JOIN locations l ON l.id = r.origin_id WHERE r.mode = 'bus'
           UNION
           SELECT l.name, unnest(r.dropping_points)
             FROM routes r JOIN locations l ON l.id = r.destination_id WHERE r.mode = 'bus'
         ) x ORDER BY city, s`
      ),
    ]);

    const byCity = {};
    for (const { city, s } of stops.rows) (byCity[city] ??= []).push(s);

    res.json({
      operators: ops.rows,
      cities: cities.rows.map((r) => r.name),
      stops: byCity,
    });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/admin/bus/routes ──────────────────────────────────────────── */

adminBusRouter.get("/routes", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `${ROUTE_SELECT} ORDER BY o.name, d.name, r.departure_time`, [localToday()]
    );
    res.json({ routes: rows.map(toRoute) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/bus/routes ─────────────────────────────────────────── */

adminBusRouter.post("/routes", async (req, res, next) => {
  const parsed = routeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the route details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const op = await operatorRow(client, d.operator);
    const origin = await cityRow(client, d.from);
    const dest = await cityRow(client, d.to);

    if (await duplicateExists(client, op.id, origin.id, dest.id, d.departure)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "That departure already exists",
        fields: { departure: `${op.name} already runs ${origin.name} → ${dest.name} at ${d.departure}` },
      });
    }

    const cols = LAYOUT_COLS[d.layout];
    const boarding = await stopsOrDefault(client, d.boardingPoints, origin);
    const dropping = await stopsOrDefault(client, d.droppingPoints, dest);

    const ins = await client.query(
      `INSERT INTO routes
         (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
          arrival_day_offset, operating_days, amenities, express,
          boarding_points, dropping_points, seat_layout, is_active)
       VALUES ($1,'bus',$2,$3,$4,$5,$6,'Daily',$7,$8,$9,$10,$11,$12)
       RETURNING id`,
      [
        op.id, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,        // lands after midnight
        d.amenities, d.express, boarding, dropping,
        JSON.stringify({ rows: d.rows, cols, aisleAfter: 2 }), d.active,
      ]
    );
    const routeId = ins.rows[0].id;

    await client.query(
      `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, refundable)
       VALUES ($1,$2,$3,$4,$5,'per person',TRUE)`,
      [routeId, FARE_CODE[d.type], d.type, d.price, d.rows * cols.length]
    );

    await client.query("COMMIT");
    res.status(201).json({ route: await fetchRoute(routeId) });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── PATCH /api/admin/bus/routes/:id ────────────────────────────────────── */
// Either { active } alone (the table's toggle) or the full route form.

adminBusRouter.patch("/routes/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad route id" });

  const body = req.body ?? {};
  if (Object.keys(body).length === 1 && typeof body.active === "boolean") {
    try {
      const { rowCount } = await query(
        "UPDATE routes SET is_active = $1 WHERE id = $2 AND mode = 'bus'", [body.active, id]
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
      `SELECT r.operator_id, r.origin_id, r.destination_id, fc.id AS fare_id
         FROM routes r JOIN fare_classes fc ON fc.route_id = r.id
        WHERE r.id = $1 AND r.mode = 'bus'
        FOR UPDATE OF r`,
      [id]
    );
    const existing = cur.rows[0];
    if (!existing) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Route not found" });
    }

    const op = await operatorRow(client, d.operator);
    const origin = await cityRow(client, d.from);
    const dest = await cityRow(client, d.to);

    // Existing tickets point at this route. Letting its operator or cities
    // change would silently rewrite what those passengers bought.
    const booked = await client.query(
      "SELECT count(*)::int AS n FROM bookings b JOIN trips t ON t.id = b.trip_id WHERE t.route_id = $1",
      [id]
    );
    const identityChanged =
      String(op.id) !== String(existing.operator_id) ||
      String(origin.id) !== String(existing.origin_id) ||
      String(dest.id) !== String(existing.destination_id);
    if (booked.rows[0].n > 0 && identityChanged) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "This route already has bookings, so its operator and cities can't change. " +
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

    // A smaller coach can't be allowed to delete seats people have paid for.
    const cols = LAYOUT_COLS[d.layout];
    const lost = await client.query(
      `SELECT DISTINCT bs.seat_label
         FROM booking_seats bs JOIN trips t ON t.id = bs.trip_id
        WHERE t.route_id = $1 AND NOT bs.released AND bs.seat_label IS NOT NULL
          AND t.travel_date >= $2::date AND NOT (bs.seat_label = ANY($3))
        ORDER BY 1`,
      [id, localToday(), validLabels(d.rows, cols)]
    );
    if (lost.rowCount) {
      await client.query("ROLLBACK");
      const seats = lost.rows.map((r) => r.seat_label).join(", ");
      return res.status(409).json({
        error: `Seats ${seats} are booked on upcoming departures and don't exist in the new layout.`,
        fields: { rows: "This layout would remove seats that are already booked" },
      });
    }

    const boarding = await stopsOrDefault(client, d.boardingPoints, origin);
    const dropping = await stopsOrDefault(client, d.droppingPoints, dest);

    await client.query(
      `UPDATE routes
          SET operator_id = $2, origin_id = $3, destination_id = $4,
              departure_time = $5, arrival_time = $6, arrival_day_offset = $7,
              amenities = $8, express = $9, boarding_points = $10, dropping_points = $11,
              seat_layout = $12, is_active = $13
        WHERE id = $1`,
      [
        id, op.id, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,
        d.amenities, d.express, boarding, dropping,
        JSON.stringify({ rows: d.rows, cols, aisleAfter: 2 }), d.active,
      ]
    );
    // Only future sales see the new fare: every booking already stores the
    // unit price and total it was charged.
    await client.query(
      "UPDATE fare_classes SET code = $2, label = $3, price = $4, capacity = $5 WHERE id = $1",
      [existing.fare_id, FARE_CODE[d.type], d.type, d.price, d.rows * cols.length]
    );

    await client.query("COMMIT");
    res.json({ route: await fetchRoute(id) });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── DELETE /api/admin/bus/routes/:id ───────────────────────────────────── */

adminBusRouter.delete("/routes/:id", async (req, res, next) => {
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

    // Its fare class and any empty dated trips go with it (ON DELETE CASCADE).
    const { rowCount } = await query("DELETE FROM routes WHERE id = $1 AND mode = 'bus'", [id]);
    if (!rowCount) return res.status(404).json({ error: "Route not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
