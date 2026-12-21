import { Router } from "express";
import { query } from "../db.js";
import { localToday, duration, hasDeparted } from "./bus.js";

export const trainRouter = Router();

/**
 * Trains don't have a per-route seat_layout row like bus does — every class
 * that isn't AC Berth shares one pool of chair coaches, and AC Berth has its
 * own pool of sleeper coaches, mirroring how the original frontend mock kept
 * a single RESERVED_COACH_SEATS/RESERVED_BERTHS map regardless of which fare
 * class a passenger picked. Two different classes never both draw from B1-B6
 * (only AC Berth does), so there's no cross-class collision to worry about.
 */
const SEAT_POOL  = { coaches: ["S1", "S2", "S3", "S4", "S5"], rows: 10, cols: ["A", "B", "C", "D"] };
const BERTH_POOL = { coaches: ["B1", "B2", "B3", "B4", "B5", "B6"], compartments: 4 };

const isBerthCode = (code) => code === "ac_berth";
const poolFor = (code) => (isBerthCode(code) ? BERTH_POOL : SEAT_POOL);
const capacityOf = (pool) =>
  "compartments" in pool
    ? pool.coaches.length * pool.compartments * 6
    : pool.coaches.length * pool.rows * pool.cols.length;

const SHORT_LABEL = {
  shovon: "SHV", snigdha: "SNI", ac_chair: "ACC", ac_berth: "ACB", first_class: "1ST",
};

/** Same suffix scheme as the frontend's makeCoachBerths: 4 compartments of
 *  2 lower + 2 upper + 1 side-lower + 1 side-upper = 24 berths per coach. */
function berthLabels() {
  const out = [];
  for (let c = 1; c <= 4; c++) {
    const base = (c - 1) * 2;
    out.push(
      { label: `${base + 1}L`, typeLabel: "Lower", type: "lower", comp: c },
      { label: `${base + 2}L`, typeLabel: "Lower", type: "lower", comp: c },
      { label: `${base + 1}U`, typeLabel: "Upper", type: "upper", comp: c },
      { label: `${base + 2}U`, typeLabel: "Upper", type: "upper", comp: c },
      { label: `${c}SL`, typeLabel: "Side Lower", type: "side-lower", comp: c },
      { label: `${c}SU`, typeLabel: "Side Upper", type: "side-upper", comp: c },
    );
  }
  return out;
}

function chairLabels(rows, cols) {
  const out = [];
  for (let r = 1; r <= rows; r++) for (const col of cols) out.push({ label: `${r}${col}`, row: r, col });
  return out;
}

/**
 * booking_seats has no per-coach uniqueness — its single index is
 * (trip_id, seat_label) — so a seat is stored as "<coach> <label>" (e.g.
 * "S2 4D") to stay unique across coaches without touching that index, which
 * bus also relies on with coach left NULL.
 */
function buildSeatMap(pool, takenSet) {
  const isBerth = "compartments" in pool;
  const seatsByCoach = {};
  for (const coach of pool.coaches) {
    seatsByCoach[coach] = isBerth
      ? berthLabels().map((b) => ({
          id: `${coach}-${b.label}`, coach, label: b.label,
          typeLabel: b.typeLabel, type: b.type, comp: b.comp,
          status: takenSet.has(`${coach} ${b.label}`) ? "reserved" : "available",
        }))
      : chairLabels(pool.rows, pool.cols).map((s) => ({
          id: `${coach}-${s.label}`, coach, label: s.label, row: s.row, col: s.col,
          status: takenSet.has(`${coach} ${s.label}`) ? "reserved" : "available",
        }));
  }
  return seatsByCoach;
}

const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/* ── GET /api/train/stations ───────────────────────────────────────────── */

trainRouter.get("/stations", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT DISTINCT l.name
         FROM locations l
         JOIN routes    r  ON (r.origin_id = l.id OR r.destination_id = l.id)
         JOIN operators op ON op.id = r.operator_id
        WHERE r.mode = 'train' AND r.is_active AND op.is_active
        ORDER BY l.name`
    );
    res.json({ stations: rows.map((r) => r.name) });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/train/routes ─────────────────────────────────────────────── */
// The full timetable, independent of any date — powers the "All Routes" page.

trainRouter.get("/routes", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT r.id::text                          AS id,
              COALESCE(r.vehicle_name, op.name)    AS operator,
              o.name                               AS "from",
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
        WHERE r.mode = 'train' AND r.is_active AND op.is_active
        GROUP BY r.id, op.name, o.name, d.name, r.departure_time, r.arrival_time,
                 r.arrival_day_offset, op.rating, r.vehicle_name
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

/* ── GET /api/train/search?from&to&date ────────────────────────────────── */

trainRouter.get("/search", async (req, res, next) => {
  const from = String(req.query.from ?? "").trim();
  const to = String(req.query.to ?? "").trim();
  const date = String(req.query.date ?? "").trim();

  const fields = {};
  if (!from) fields.from = "Choose a departure station";
  if (!to) fields.to = "Choose a destination station";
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
    // the first time anyone looks for that day (same as bus).
    await query(
      `INSERT INTO trips (route_id, travel_date)
       SELECT r.id, $3::date
         FROM routes r
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o ON o.id = r.origin_id
         JOIN locations d ON d.id = r.destination_id
        WHERE r.mode = 'train' AND r.is_active AND op.is_active
          AND lower(o.name) = lower($1) AND lower(d.name) = lower($2)
       ON CONFLICT (route_id, travel_date) DO NOTHING`,
      [from, to, date]
    );

    const { rows } = await query(
      `SELECT t.id::text                       AS trip_id,
              COALESCE(r.vehicle_name, op.name) AS name,
              COALESCE(r.vehicle_number, '')    AS number,
              o.name AS "from", o.code AS from_code,
              d.name AS "to",   d.code AS to_code,
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset               AS day_offset,
              r.operating_days,
              fc.id::text AS fare_class_id, fc.code, fc.label, fc.price::float AS price
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE t.travel_date = $3::date AND t.status = 'scheduled'
          AND r.mode = 'train' AND r.is_active AND op.is_active
          AND lower(o.name) = lower($1) AND lower(d.name) = lower($2)
        ORDER BY r.departure_time, fc.price`,
      [from, to, date]
    );

    const tripIds = [...new Set(rows.map((r) => r.trip_id))];
    // How many seats are already sold per trip, split into the two shared
    // pools (chair vs berth) rather than per fare class — see SEAT_POOL note.
    const bookedByTrip = {};
    if (tripIds.length) {
      const { rows: bookedRows } = await query(
        `SELECT trip_id::text AS trip_id, coach, count(*)::int AS n
           FROM booking_seats
          WHERE trip_id = ANY($1::bigint[]) AND NOT released AND seat_label IS NOT NULL
          GROUP BY trip_id, coach`,
        [tripIds]
      );
      for (const b of bookedRows) {
        bookedByTrip[b.trip_id] ??= { seat: 0, berth: 0 };
        if (BERTH_POOL.coaches.includes(b.coach)) bookedByTrip[b.trip_id].berth += b.n;
        else bookedByTrip[b.trip_id].seat += b.n;
      }
    }

    const byTrip = new Map();
    for (const r of rows) {
      if (!byTrip.has(r.trip_id)) {
        byTrip.set(r.trip_id, {
          id: r.trip_id,
          name: r.name,
          number: r.number,
          fromStation: r.from,
          toStation: r.to,
          fromCode: r.from_code ?? r.from.slice(0, 3).toUpperCase(),
          toCode: r.to_code ?? r.to.slice(0, 3).toUpperCase(),
          departure: r.departure,
          arrival: r.arrival,
          duration: duration(r.departure, r.arrival, r.day_offset),
          days: r.operating_days,
          classes: [],
        });
      }
      const pool = poolFor(r.code);
      const booked = bookedByTrip[r.trip_id]?.[isBerthCode(r.code) ? "berth" : "seat"] ?? 0;
      byTrip.get(r.trip_id).classes.push({
        id: r.fare_class_id,
        code: r.code,
        label: r.label,
        shortLabel: SHORT_LABEL[r.code] ?? r.label.slice(0, 3).toUpperCase(),
        price: r.price,
        available: Math.max(0, capacityOf(pool) - booked),
      });
    }

    res.json({ from, to, date, results: [...byTrip.values()] });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/train/trips/:tripId/classes/:fareClassId ─────────────────── */
// The coach-by-coach seat/berth map for one class of one dated departure.

trainRouter.get("/trips/:tripId/classes/:fareClassId", async (req, res, next) => {
  const tripId = Number(req.params.tripId);
  const fareClassId = Number(req.params.fareClassId);
  if (!Number.isInteger(tripId) || !Number.isInteger(fareClassId)) {
    return res.status(400).json({ error: "Bad id" });
  }

  try {
    const { rows } = await query(
      `SELECT t.id::text AS trip_id, to_char(t.travel_date,'YYYY-MM-DD') AS date, t.status,
              COALESCE(r.vehicle_name, op.name) AS name,
              COALESCE(r.vehicle_number, '')    AS number,
              o.name AS "from", d.name AS "to",
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset AS day_offset,
              fc.id::text AS fare_class_id, fc.code, fc.label, fc.price::float AS price
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.id = $2 AND fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'train' AND r.is_active AND op.is_active`,
      [tripId, fareClassId]
    );
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: "That departure or class no longer exists" });
    if (trip.status !== "scheduled") {
      return res.status(409).json({ error: "This departure has been cancelled" });
    }
    if (hasDeparted(trip.date, trip.departure)) {
      return res.status(409).json({ error: "This train has already departed" });
    }

    const pool = poolFor(trip.code);
    const takenRes = await query(
      `SELECT seat_label FROM booking_seats
        WHERE trip_id = $1 AND NOT released AND seat_label IS NOT NULL AND coach = ANY($2::text[])`,
      [tripId, pool.coaches]
    );
    const takenSet = new Set(takenRes.rows.map((r) => r.seat_label));

    res.json({
      trip: {
        id: trip.trip_id,
        date: trip.date,
        name: trip.name,
        number: trip.number,
        from: trip.from,
        to: trip.to,
        departure: trip.departure,
        arrival: trip.arrival,
        duration: duration(trip.departure, trip.arrival, trip.day_offset),
        fareClassId: trip.fare_class_id,
        classLabel: trip.label,
        classCode: trip.code,
        price: trip.price,
      },
      isBerth: isBerthCode(trip.code),
      coaches: pool.coaches,
      seatsByCoach: buildSeatMap(pool, takenSet),
    });
  } catch (err) {
    next(err);
  }
});

export { poolFor, isBerthCode, capacityOf, SEAT_POOL, BERTH_POOL };
