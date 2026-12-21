import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { localToday, duration } from "./bus.js";
import { poolFor, capacityOf } from "./air.js";

/**
 * Admin management of flight routes: /api/admin/air/*
 *
 * Airlines own their own routes, the same way bus companies do (unlike train,
 * where a single national operator runs every route) — so this form asks for
 * an airline, looks it up or creates it once, and never touches a shared
 * operator the way admin-train.js does.
 */
export const adminAirRouter = Router();

adminAirRouter.use(requireAdmin);

// The only two cabins air.js's seat-map generator knows how to build a map
// for — see ECONOMY_POOL / BUSINESS_POOL there.
const CABIN_DEFS = [
  { code: "economy", label: "Economy" },
  { code: "business", label: "Business" },
];
const CABIN_LABEL = Object.fromEntries(CABIN_DEFS.map((c) => [c.code, c.label]));
const CABIN_CODES = CABIN_DEFS.map((c) => c.code);
const PALETTE = ["#0066B3", "#C41E3A", "#1565C0", "#00838F", "#7c3aed", "#b45309", "#0e7490", "#be123c"];

// Known domestic airports, so typing "Dhaka" reuses the real IATA code and
// airport name instead of inventing one. An unknown city still works — it
// just gets a generated code and a generic airport name.
const KNOWN_AIRPORTS = {
  "dhaka": { code: "DAC", name: "Hazrat Shahjalal International" },
  "chittagong": { code: "CGP", name: "Shah Amanat International" },
  "chattogram": { code: "CGP", name: "Shah Amanat International" },
  "sylhet": { code: "ZYL", name: "Osmani International" },
  "cox's bazar": { code: "CXB", name: "Cox's Bazar Airport" },
  "coxs bazar": { code: "CXB", name: "Cox's Bazar Airport" },
  "jessore": { code: "JSR", name: "Jessore Airport" },
  "rajshahi": { code: "RJH", name: "Shah Mokhdum Airport" },
  "barisal": { code: "BZL", name: "Barisal Airport" },
  "saidpur": { code: "SPD", name: "Saidpur Airport" },
};

const clean = (s) => s.trim().replace(/\s+/g, " ");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time");

const routeSchema = z
  .object({
    operator: z.string().trim().min(2, "Airline is required").max(120).transform(clean),
    flightNumber: z.string().trim().min(1, "Flight number is required").max(20).transform(clean),
    aircraft: z.string().trim().max(60).default("").transform(clean),
    from: z.string().trim().min(2, "Origin city is required").max(80).transform(clean),
    to: z.string().trim().min(2, "Destination city is required").max(80).transform(clean),
    departure: hhmm,
    arrival: hhmm,
    cabins: z.array(z.object({
      code: z.enum(CABIN_CODES, { errorMap: () => ({ message: "Unknown cabin" }) }),
      price: z.coerce.number({ invalid_type_error: "Enter a fare" })
        .positive("Fare must be more than ৳0").max(100000, "That fare looks too high"),
      baggage: z.string().trim().min(1, "Enter a baggage allowance").max(20).default("20kg"),
      refundable: z.boolean().default(true),
    })).min(1, "Add at least one cabin"),
    active: z.boolean().default(true),
  })
  .refine((d) => d.from.toLowerCase() !== d.to.toLowerCase(),
          { message: "Destination must differ from origin", path: ["to"] })
  .refine((d) => d.departure !== d.arrival,
          { message: "Arrival can't be the same as departure", path: ["arrival"] })
  .refine((d) => new Set(d.cabins.map((c) => c.code)).size === d.cabins.length,
          { message: "The same cabin was added twice", path: ["cabins"] });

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
         COALESCE(r.vehicle_number, '') AS "flightNumber",
         COALESCE(r.vehicle_name, '')   AS aircraft,
         o.city AS "from", d.city AS "to",
         o.code AS "fromCode", d.code AS "toCode",
         to_char(r.departure_time, 'HH24:MI') AS departure,
         to_char(r.arrival_time,   'HH24:MI') AS arrival,
         r.arrival_day_offset,
         r.is_active,
         (
           SELECT json_agg(json_build_object(
                    'id', fc.id::text, 'code', fc.code, 'label', fc.label,
                    'price', fc.price::float, 'baggage', fc.baggage, 'refundable', fc.refundable
                  ) ORDER BY fc.id)
             FROM fare_classes fc WHERE fc.route_id = r.id
         ) AS cabins,
         (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE t.route_id = r.id AND b.status NOT IN ('cancelled', 'refunded')
             AND t.travel_date >= $1::date)::int AS upcoming,
         (SELECT count(*) FROM bookings b JOIN trips t ON t.id = b.trip_id
           WHERE t.route_id = r.id)::int AS total
    FROM routes r
    JOIN operators op ON op.id = r.operator_id
    JOIN locations o  ON o.id  = r.origin_id
    JOIN locations d  ON d.id  = r.destination_id
   WHERE r.mode = 'air'
`;

function toRoute(row) {
  return {
    id: row.id,
    operator: row.operator,
    color: row.color,
    flightNumber: row.flightNumber,
    aircraft: row.aircraft,
    from: row.from,
    to: row.to,
    fromCode: row.fromCode,
    toCode: row.toCode,
    departure: row.departure,
    arrival: row.arrival,
    overnight: row.arrival_day_offset > 0,
    duration: duration(row.departure, row.arrival, row.arrival_day_offset),
    cabins: row.cabins ?? [],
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

async function operatorRow(db, name) {
  const found = await db.query(
    "SELECT id, name FROM operators WHERE mode = 'air' AND lower(name) = lower($1)", [name]
  );
  if (found.rows[0]) return found.rows[0];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ins = await db.query(
    "INSERT INTO operators (name, mode, brand_color) VALUES ($1, 'air', $2) RETURNING id, name",
    [name, PALETTE[h % PALETTE.length]]
  );
  return ins.rows[0];
}

/** Looks up an existing airport by city first (so re-typing "Dhaka" always
 *  reuses the same row), otherwise creates one from the known IATA table or,
 *  failing that, a generated code — same fallback shape as train.js's
 *  station-code fallback for search results. */
async function airportRow(db, cityName) {
  const found = await db.query(
    "SELECT id, code, city, name FROM locations WHERE kind = 'airport' AND lower(city) = lower($1)", [cityName]
  );
  if (found.rows[0]) return found.rows[0];

  const known = KNOWN_AIRPORTS[cityName.trim().toLowerCase()];
  const code = known?.code ?? cityName.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase().padEnd(3, "X");
  const name = known?.name ?? `${cityName} Airport`;

  const clash = await db.query("SELECT city FROM locations WHERE kind = 'airport' AND code = $1", [code]);
  if (clash.rows[0]) {
    const err = new Error(`Airport code ${code} is already used by ${clash.rows[0].city}. Try a more specific city name.`);
    err.isAirportClash = true;
    throw err;
  }

  const ins = await db.query(
    "INSERT INTO locations (kind, code, name, city) VALUES ('airport', $1, $2, $3) RETURNING id, code, city, name",
    [code, name, cityName]
  );
  return ins.rows[0];
}

async function duplicateExists(db, operatorId, originId, destId, departure, exceptId = 0) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM routes
      WHERE mode = 'air' AND operator_id = $1 AND origin_id = $2
        AND destination_id = $3 AND departure_time = $4 AND id <> $5`,
    [operatorId, originId, destId, departure, exceptId]
  );
  return rowCount > 0;
}

/* ── GET /api/admin/air/options ─────────────────────────────────────────── */

adminAirRouter.get("/options", async (_req, res, next) => {
  try {
    const [ops, airports] = await Promise.all([
      query("SELECT name, COALESCE(brand_color, '#12244A') AS color FROM operators WHERE mode = 'air' ORDER BY name"),
      query("SELECT code, city, name FROM locations WHERE kind = 'airport' ORDER BY city"),
    ]);
    res.json({
      operators: ops.rows,
      airports: airports.rows,
      cabins: CABIN_DEFS,
    });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/admin/air/routes ──────────────────────────────────────────── */

adminAirRouter.get("/routes", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `${ROUTE_SELECT} ORDER BY o.city, d.city, r.departure_time`, [localToday()]
    );
    res.json({ routes: rows.map(toRoute) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/air/routes ─────────────────────────────────────────── */

adminAirRouter.post("/routes", async (req, res, next) => {
  const parsed = routeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the flight details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const op = await operatorRow(client, d.operator);
    let origin, dest;
    try {
      origin = await airportRow(client, d.from);
      dest = await airportRow(client, d.to);
    } catch (err) {
      await client.query("ROLLBACK");
      if (err.isAirportClash) return res.status(400).json({ error: err.message, fields: { from: err.message } });
      throw err;
    }

    if (await duplicateExists(client, op.id, origin.id, dest.id, d.departure)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "That departure already exists",
        fields: { departure: `${op.name} already runs ${origin.city} → ${dest.city} at ${d.departure}` },
      });
    }

    const ins = await client.query(
      `INSERT INTO routes
         (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
          arrival_day_offset, operating_days, vehicle_name, vehicle_number, is_active)
       VALUES ($1,'air',$2,$3,$4,$5,$6,'Daily',$7,$8,$9)
       RETURNING id`,
      [
        op.id, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,   // lands after midnight
        d.aircraft || null, d.flightNumber, d.active,
      ]
    );
    const routeId = ins.rows[0].id;

    for (const c of d.cabins) {
      await client.query(
        `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, baggage, refundable)
         VALUES ($1,$2,$3,$4,$5,'per person',$6,$7)`,
        [routeId, c.code, CABIN_LABEL[c.code], c.price, capacityOf(poolFor(c.code)), c.baggage, c.refundable]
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

/* ── PATCH /api/admin/air/routes/:id ────────────────────────────────────── */
// Either { active } alone (the table's toggle) or the full route form.

adminAirRouter.patch("/routes/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad route id" });

  const body = req.body ?? {};
  if (Object.keys(body).length === 1 && typeof body.active === "boolean") {
    try {
      const { rowCount } = await query(
        "UPDATE routes SET is_active = $1 WHERE id = $2 AND mode = 'air'", [body.active, id]
      );
      if (!rowCount) return res.status(404).json({ error: "Route not found" });
      return res.json({ route: await fetchRoute(id) });
    } catch (err) {
      return next(err);
    }
  }

  const parsed = routeSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the flight details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const cur = await client.query(
      `SELECT operator_id, origin_id, destination_id FROM routes WHERE id = $1 AND mode = 'air' FOR UPDATE`,
      [id]
    );
    if (!cur.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Route not found" });
    }

    const op = await operatorRow(client, d.operator);
    let origin, dest;
    try {
      origin = await airportRow(client, d.from);
      dest = await airportRow(client, d.to);
    } catch (err) {
      await client.query("ROLLBACK");
      if (err.isAirportClash) return res.status(400).json({ error: err.message, fields: { from: err.message } });
      throw err;
    }

    // Existing tickets point at this route. Letting its airline or airports
    // change would silently rewrite what those passengers bought.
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
        error: "This flight already has bookings, so its airline and airports can't change. " +
               "Deactivate it and add a new route instead.",
      });
    }

    if (await duplicateExists(client, op.id, origin.id, dest.id, d.departure, id)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "That departure already exists",
        fields: { departure: `${op.name} already runs ${origin.city} → ${dest.city} at ${d.departure}` },
      });
    }

    await client.query(
      `UPDATE routes
          SET operator_id = $2, origin_id = $3, destination_id = $4, departure_time = $5, arrival_time = $6,
              arrival_day_offset = $7, vehicle_name = $8, vehicle_number = $9, is_active = $10
        WHERE id = $1`,
      [
        id, op.id, origin.id, dest.id, d.departure, d.arrival,
        d.arrival <= d.departure ? 1 : 0,
        d.aircraft || null, d.flightNumber, d.active,
      ]
    );

    // Reconcile cabins: update prices/baggage for cabins kept, insert new
    // ones, and try to drop ones removed from the form. A cabin that's been
    // sold can't be dropped — fare_classes' ON DELETE RESTRICT stops that.
    const existing = await client.query(
      "SELECT id, code FROM fare_classes WHERE route_id = $1", [id]
    );
    const wanted = new Map(d.cabins.map((c) => [c.code, c]));
    const existingByCode = new Map(existing.rows.map((r) => [r.code, r]));

    for (const row of existing.rows) {
      if (!wanted.has(row.code)) {
        try {
          await client.query("DELETE FROM fare_classes WHERE id = $1", [row.id]);
        } catch (err) {
          if (err.code === "23503") {
            await client.query("ROLLBACK");
            return res.status(409).json({
              error: `${CABIN_LABEL[row.code] ?? row.code} has bookings on record and can't be removed. ` +
                     "Leave it in the form (you can still change its price) instead.",
            });
          }
          throw err;
        }
      }
    }
    for (const c of d.cabins) {
      const found = existingByCode.get(c.code);
      if (found) {
        await client.query(
          "UPDATE fare_classes SET price = $2, label = $3, baggage = $4, refundable = $5 WHERE id = $1",
          [found.id, c.price, CABIN_LABEL[c.code], c.baggage, c.refundable]
        );
      } else {
        await client.query(
          `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, baggage, refundable)
           VALUES ($1,$2,$3,$4,$5,'per person',$6,$7)`,
          [id, c.code, CABIN_LABEL[c.code], c.price, capacityOf(poolFor(c.code)), c.baggage, c.refundable]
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

/* ── DELETE /api/admin/air/routes/:id ───────────────────────────────────── */

adminAirRouter.delete("/routes/:id", async (req, res, next) => {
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
        error: `This flight has ${n} booking${n === 1 ? "" : "s"} on record, so it can't be deleted. ` +
               "Set it to Inactive to stop new sales instead.",
      });
    }

    const { rowCount } = await query("DELETE FROM routes WHERE id = $1 AND mode = 'air'", [id]);
    if (!rowCount) return res.status(404).json({ error: "Route not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
