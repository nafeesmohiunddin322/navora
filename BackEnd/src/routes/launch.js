import { Router } from "express";
import { query } from "../db.js";
import { localToday, duration, hasDeparted } from "./bus.js";

export const launchRouter = Router();

/**
 * Every class — including open Deck seating — gets numbered units a
 * traveller can pick individually, the same way bus/train/air seats work.
 * A cabin class's "seat" is really a whole cabin (e.g. "S3" is Single Cabin
 * #3), which is why booking_seats.seat_label still means "the unit this
 * booking occupies" even when that unit sleeps two people.
 */
const CLASS_DEFS = [
  { code: "deck",   label: "Deck",         labelBn: "ডেক",            unitLabel: "per person" },
  { code: "single", label: "Single Cabin", labelBn: "এক বার্থ কেবিন", unitLabel: "per cabin" },
  { code: "double", label: "Double Cabin", labelBn: "দুই বার্থ কেবিন", unitLabel: "per cabin" },
  { code: "vip",    label: "VIP Cabin",    labelBn: "ভিআইপি কেবিন",   unitLabel: "per cabin" },
];
const CLASS_COLOR = { deck: "#0284c7", single: "#7c3aed", double: "#0e7490", vip: "#b45309" };
// The prefix each class's numbered units use — "D14" is Deck seat 14, "S3" is
// Single Cabin #3. Capacity (and so the valid number range) is per-route,
// set by the admin form, not a fixed pool like train's coaches.
const CLASS_PREFIX = { deck: "D", single: "S", double: "DB", vip: "V" };

const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function buildUnits(code, capacity, takenSet) {
  const prefix = CLASS_PREFIX[code] ?? "U";
  const units = [];
  for (let i = 1; i <= capacity; i++) {
    const label = `${prefix}${i}`;
    units.push({ id: label, label, status: takenSet.has(label) ? "reserved" : "available" });
  }
  return units;
}

/* ── GET /api/launch/ghats ──────────────────────────────────────────────── */

launchRouter.get("/ghats", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT DISTINCT l.name
         FROM locations l
         JOIN routes    r  ON (r.origin_id = l.id OR r.destination_id = l.id)
         JOIN operators op ON op.id = r.operator_id
        WHERE r.mode = 'launch' AND r.is_active AND op.is_active
        ORDER BY l.name`
    );
    res.json({ ghats: rows.map((r) => r.name) });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/launch/routes ──────────────────────────────────────────────── */
// The full timetable, independent of any date — powers the "All Routes" page.

launchRouter.get("/routes", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT r.id::text                          AS id,
              op.name                              AS operator,
              o.name                                AS "from",
              d.name                                AS "to",
              to_char(r.departure_time,'HH24:MI')  AS departure,
              to_char(r.arrival_time,'HH24:MI')    AS arrival,
              r.arrival_day_offset                 AS day_offset,
              op.rating::float                     AS rating,
              min(fc.price)::float                 AS price
         FROM routes r
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE r.mode = 'launch' AND r.is_active AND op.is_active
        GROUP BY r.id, op.name, o.name, d.name, r.departure_time, r.arrival_time,
                 r.arrival_day_offset, op.rating
        ORDER BY o.name, d.name, r.departure_time`
    );

    const routes = rows.map((r) => ({
      id: r.id,
      operator: r.operator,
      from: r.from,
      to: r.to,
      departure: r.departure,
      arrival: r.arrival,
      duration: duration(r.departure, r.arrival, r.day_offset),
      price: r.price,
      rating: r.rating ?? 0,
    }));

    res.json({ routes });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/launch/search?from&to&date ────────────────────────────────── */

launchRouter.get("/search", async (req, res, next) => {
  const from = String(req.query.from ?? "").trim();
  const to = String(req.query.to ?? "").trim();
  const date = String(req.query.date ?? "").trim();

  const fields = {};
  if (!from) fields.from = "Choose a departure ghat";
  if (!to) fields.to = "Choose a destination ghat";
  if (from && to && from.toLowerCase() === to.toLowerCase()) {
    fields.to = "Destination must differ from origin";
  }
  if (!isValidDate(date)) fields.date = "Choose a travel date";
  else if (date < localToday()) fields.date = "That date has already passed";

  if (Object.keys(fields).length) {
    return res.status(400).json({ error: "Check your search", fields });
  }

  try {
    // A route is a repeating timetable; the dated departure is materialised
    // the first time anyone looks for that day (same as bus/train/air).
    await query(
      `INSERT INTO trips (route_id, travel_date)
       SELECT r.id, $3::date
         FROM routes r
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o ON o.id = r.origin_id
         JOIN locations d ON d.id = r.destination_id
        WHERE r.mode = 'launch' AND r.is_active AND op.is_active
          AND lower(o.name) = lower($1) AND lower(d.name) = lower($2)
       ON CONFLICT (route_id, travel_date) DO NOTHING`,
      [from, to, date]
    );

    const { rows } = await query(
      `SELECT t.id::text                        AS trip_id,
              COALESCE(r.vehicle_name, op.name) AS name,
              op.name                            AS operator,
              COALESCE(op.brand_color, '#12244A') AS color,
              o.name AS "from", d.name AS "to",
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset               AS day_offset,
              r.operating_days,
              fc.id::text AS fare_class_id, fc.code, fc.label, fc.label_bn,
              fc.price::float AS price, fc.capacity, fc.unit_label,
              fc.description, fc.amenities
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE t.travel_date = $3::date AND t.status = 'scheduled'
          AND r.mode = 'launch' AND r.is_active AND op.is_active
          AND lower(o.name) = lower($1) AND lower(d.name) = lower($2)
        ORDER BY r.departure_time, fc.price`,
      [from, to, date]
    );

    const tripIds = [...new Set(rows.map((r) => r.trip_id))];
    const bookedByTrip = {};
    if (tripIds.length) {
      const { rows: bookedRows } = await query(
        `SELECT trip_id::text AS trip_id, fare_class_id::text AS fare_class_id, count(*)::int AS n
           FROM booking_seats
          WHERE trip_id = ANY($1::bigint[]) AND NOT released
          GROUP BY trip_id, fare_class_id`,
        [tripIds]
      );
      for (const b of bookedRows) {
        bookedByTrip[b.trip_id] ??= {};
        bookedByTrip[b.trip_id][b.fare_class_id] = b.n;
      }
    }

    const byTrip = new Map();
    for (const r of rows) {
      if (!byTrip.has(r.trip_id)) {
        byTrip.set(r.trip_id, {
          id: r.trip_id,
          date,
          name: r.name,
          operator: r.operator,
          fromGhat: r.from,
          toGhat: r.to,
          departure: r.departure,
          arrival: r.arrival,
          duration: duration(r.departure, r.arrival, r.day_offset),
          days: r.operating_days,
          color: r.color,
          logoLetter: r.operator.charAt(0).toUpperCase(),
          classes: [],
        });
      }
      const booked = bookedByTrip[r.trip_id]?.[r.fare_class_id] ?? 0;
      byTrip.get(r.trip_id).classes.push({
        id: r.fare_class_id,
        code: r.code,
        label: r.label,
        labelBn: r.label_bn ?? "",
        description: r.description ?? "",
        pricePerUnit: r.price,
        unitLabel: r.unit_label,
        capacity: r.capacity,
        available: Math.max(0, r.capacity - booked),
        amenities: r.amenities ?? [],
        color: CLASS_COLOR[r.code] ?? "#12244A",
      });
    }

    res.json({ from, to, date, results: [...byTrip.values()] });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/launch/trips/:tripId/classes/:fareClassId ─────────────────── */
// The unit map (deck seats or cabins) for one class of one dated departure.

launchRouter.get("/trips/:tripId/classes/:fareClassId", async (req, res, next) => {
  const tripId = Number(req.params.tripId);
  const fareClassId = Number(req.params.fareClassId);
  if (!Number.isInteger(tripId) || !Number.isInteger(fareClassId)) {
    return res.status(400).json({ error: "Bad id" });
  }

  try {
    const { rows } = await query(
      `SELECT t.id::text AS trip_id, to_char(t.travel_date,'YYYY-MM-DD') AS date, t.status,
              COALESCE(r.vehicle_name, op.name) AS name, op.name AS operator,
              o.name AS "from", d.name AS "to",
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset AS day_offset,
              fc.id::text AS fare_class_id, fc.code, fc.label, fc.label_bn, fc.price::float AS price,
              fc.capacity, fc.unit_label, fc.description, fc.amenities
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.id = $2 AND fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'launch' AND r.is_active AND op.is_active`,
      [tripId, fareClassId]
    );
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: "That departure or class no longer exists" });
    if (trip.status !== "scheduled") {
      return res.status(409).json({ error: "This departure has been cancelled" });
    }
    if (hasDeparted(trip.date, trip.departure)) {
      return res.status(409).json({ error: "This launch has already departed" });
    }

    const takenRes = await query(
      `SELECT seat_label FROM booking_seats
        WHERE trip_id = $1 AND fare_class_id = $2 AND NOT released AND seat_label IS NOT NULL`,
      [tripId, fareClassId]
    );
    const takenSet = new Set(takenRes.rows.map((r) => r.seat_label));

    res.json({
      trip: {
        id: trip.trip_id,
        date: trip.date,
        name: trip.name,
        operator: trip.operator,
        from: trip.from,
        to: trip.to,
        departure: trip.departure,
        arrival: trip.arrival,
        duration: duration(trip.departure, trip.arrival, trip.day_offset),
        fareClassId: trip.fare_class_id,
        classCode: trip.code,
        classLabel: trip.label,
        classLabelBn: trip.label_bn ?? "",
        price: trip.price,
        unitLabel: trip.unit_label,
        description: trip.description ?? "",
        amenities: trip.amenities ?? [],
        capacity: trip.capacity,
      },
      units: buildUnits(trip.code, trip.capacity, takenSet),
    });
  } catch (err) {
    next(err);
  }
});

export { CLASS_DEFS, CLASS_COLOR, CLASS_PREFIX, buildUnits };
