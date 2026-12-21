import { Router } from "express";
import { query } from "../db.js";
import { localToday, duration, hasDeparted } from "./bus.js";

export const airRouter = Router();

/**
 * Flights have no coaches or compartments — every cabin is one flat pool of
 * rows and columns, mirroring the original frontend mock's makeAirSeats:
 * business is rows 1-4 (A,B,D,F), economy is rows 5-20 (A-F). The two pools
 * never share a row, so a plain seat label ("14C") stays unique per trip
 * without needing a coach prefix the way train does.
 */
const ECONOMY_POOL = { code: "economy", rows: [5, 20], cols: ["A", "B", "C", "D", "E", "F"] };
const BUSINESS_POOL = { code: "business", rows: [1, 4], cols: ["A", "B", "D", "F"] };

const isBusinessCode = (code) => code === "business";
const poolFor = (code) => (isBusinessCode(code) ? BUSINESS_POOL : ECONOMY_POOL);
const capacityOf = (pool) => (pool.rows[1] - pool.rows[0] + 1) * pool.cols.length;

function seatType(pool, col) {
  if (col === "A" || col === "F") return "window";
  if (pool.cols.length === 6 && (col === "B" || col === "E")) return "middle";
  return "aisle";
}

function buildSeats(pool, takenSet) {
  const seats = [];
  for (let r = pool.rows[0]; r <= pool.rows[1]; r++) {
    for (const col of pool.cols) {
      const label = `${r}${col}`;
      seats.push({
        id: label, label, row: r, col,
        type: seatType(pool, col),
        cabin: pool.code,
        status: takenSet.has(label) ? "reserved" : "available",
      });
    }
  }
  return seats;
}

const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/* ── GET /api/air/airports ──────────────────────────────────────────────── */

airRouter.get("/airports", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT DISTINCT l.code, l.city, l.name
         FROM locations l
         JOIN routes    r  ON (r.origin_id = l.id OR r.destination_id = l.id)
         JOIN operators op ON op.id = r.operator_id
        WHERE r.mode = 'air' AND r.is_active AND op.is_active AND l.kind = 'airport'
        ORDER BY l.city`
    );
    res.json({ airports: rows });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/air/routes ─────────────────────────────────────────────────── */
// The full timetable, independent of any date — powers the "All Routes" page.

airRouter.get("/routes", async (_req, res, next) => {
  try {
    // from/to are IATA codes here (not city names) so a click on an "All
    // Routes" card can feed straight into /api/air/search, which keys on
    // airport code the same way Home's airport picker does.
    const { rows } = await query(
      `SELECT r.id::text                          AS id,
              op.name                              AS operator,
              o.code                               AS "from",
              d.code                                AS "to",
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
        WHERE r.mode = 'air' AND r.is_active AND op.is_active
        GROUP BY r.id, op.name, o.code, d.code, r.departure_time, r.arrival_time,
                 r.arrival_day_offset, op.rating
        ORDER BY o.code, d.code, r.departure_time`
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

/* ── GET /api/air/search?from&to&date ───────────────────────────────────── */
// from/to are IATA codes (DAC, CGP, ...), matching Home's airport picker.

airRouter.get("/search", async (req, res, next) => {
  const from = String(req.query.from ?? "").trim().toUpperCase();
  const to = String(req.query.to ?? "").trim().toUpperCase();
  const date = String(req.query.date ?? "").trim();

  const fields = {};
  if (!from) fields.from = "Choose a departure airport";
  if (!to) fields.to = "Choose a destination airport";
  if (from && to && from === to) fields.to = "Destination must differ from origin";
  if (!isValidDate(date)) fields.date = "Choose a travel date";
  else if (date < localToday()) fields.date = "That date has already passed";

  if (Object.keys(fields).length) {
    return res.status(400).json({ error: "Check your search", fields });
  }

  try {
    // A route is a repeating timetable; the dated departure is materialised
    // the first time anyone looks for that day (same as bus/train).
    await query(
      `INSERT INTO trips (route_id, travel_date)
       SELECT r.id, $3::date
         FROM routes r
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o ON o.id = r.origin_id
         JOIN locations d ON d.id = r.destination_id
        WHERE r.mode = 'air' AND r.is_active AND op.is_active
          AND o.code = $1 AND d.code = $2
       ON CONFLICT (route_id, travel_date) DO NOTHING`,
      [from, to, date]
    );

    const { rows } = await query(
      `SELECT t.id::text AS trip_id,
              op.name AS airline, COALESCE(op.brand_color, '#12244A') AS color,
              COALESCE(r.vehicle_number, '') AS flight_number,
              COALESCE(r.vehicle_name, '')   AS aircraft,
              o.city AS from_city, o.code AS from_code, o.name AS from_airport,
              d.city AS to_city,   d.code AS to_code,   d.name AS to_airport,
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset               AS day_offset,
              fc.id::text AS fare_class_id, fc.code, fc.label, fc.price::float AS price,
              fc.baggage, fc.refundable, fc.capacity
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE t.travel_date = $3::date AND t.status = 'scheduled'
          AND r.mode = 'air' AND r.is_active AND op.is_active
          AND o.code = $1 AND d.code = $2
        ORDER BY r.departure_time, fc.price`,
      [from, to, date]
    );

    const tripIds = [...new Set(rows.map((r) => r.trip_id))];
    const bookedByTrip = {};
    if (tripIds.length) {
      const { rows: bookedRows } = await query(
        `SELECT bs.trip_id::text AS trip_id, fc.code, count(*)::int AS n
           FROM booking_seats bs
           JOIN fare_classes fc ON fc.id = bs.fare_class_id
          WHERE bs.trip_id = ANY($1::bigint[]) AND NOT bs.released AND bs.seat_label IS NOT NULL
          GROUP BY bs.trip_id, fc.code`,
        [tripIds]
      );
      for (const b of bookedRows) {
        bookedByTrip[b.trip_id] ??= {};
        bookedByTrip[b.trip_id][b.code] = b.n;
      }
    }

    const byTrip = new Map();
    for (const r of rows) {
      if (!byTrip.has(r.trip_id)) {
        const codeMatch = r.flight_number.match(/^[A-Za-z]+/);
        byTrip.set(r.trip_id, {
          id: r.trip_id,
          date,
          airline: r.airline,
          airlineCode: (codeMatch ? codeMatch[0] : r.airline.slice(0, 2)).toUpperCase(),
          flightNumber: r.flight_number,
          fromCity: r.from_city, fromCode: r.from_code, fromAirport: r.from_airport,
          toCity: r.to_city, toCode: r.to_code, toAirport: r.to_airport,
          departure: r.departure,
          arrival: r.arrival,
          duration: duration(r.departure, r.arrival, r.day_offset),
          aircraft: r.aircraft,
          stops: 0,
          color: r.color,
          logoLetter: r.airline.charAt(0).toUpperCase(),
          cabins: [],
        });
      }
      const booked = bookedByTrip[r.trip_id]?.[r.code] ?? 0;
      byTrip.get(r.trip_id).cabins.push({
        id: r.fare_class_id,
        code: r.code,
        label: r.label,
        price: r.price,
        seatsLeft: Math.max(0, r.capacity - booked),
        baggage: r.baggage ?? "20kg",
        refundable: r.refundable,
      });
    }

    res.json({ from, to, date, results: [...byTrip.values()] });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/air/trips/:tripId/classes/:fareClassId ────────────────────── */
// The seat map for one cabin of one dated departure.

airRouter.get("/trips/:tripId/classes/:fareClassId", async (req, res, next) => {
  const tripId = Number(req.params.tripId);
  const fareClassId = Number(req.params.fareClassId);
  if (!Number.isInteger(tripId) || !Number.isInteger(fareClassId)) {
    return res.status(400).json({ error: "Bad id" });
  }

  try {
    const { rows } = await query(
      `SELECT t.id::text AS trip_id, to_char(t.travel_date,'YYYY-MM-DD') AS date, t.status,
              op.name AS airline, COALESCE(r.vehicle_number, '') AS flight_number,
              o.city AS "from", d.city AS "to",
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset AS day_offset,
              fc.id::text AS fare_class_id, fc.code, fc.label, fc.price::float AS price, fc.baggage
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.id = $2 AND fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'air' AND r.is_active AND op.is_active`,
      [tripId, fareClassId]
    );
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: "That flight or cabin no longer exists" });
    if (trip.status !== "scheduled") {
      return res.status(409).json({ error: "This flight has been cancelled" });
    }
    if (hasDeparted(trip.date, trip.departure)) {
      return res.status(409).json({ error: "This flight has already departed" });
    }

    const pool = poolFor(trip.code);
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
        airline: trip.airline,
        flightNumber: trip.flight_number,
        from: trip.from,
        to: trip.to,
        departure: trip.departure,
        arrival: trip.arrival,
        duration: duration(trip.departure, trip.arrival, trip.day_offset),
        fareClassId: trip.fare_class_id,
        classLabel: trip.label,
        classCode: trip.code,
        price: trip.price,
        baggage: trip.baggage,
      },
      isBusiness: isBusinessCode(trip.code),
      seats: buildSeats(pool, takenSet),
    });
  } catch (err) {
    next(err);
  }
});

export { poolFor, isBusinessCode, capacityOf, ECONOMY_POOL, BUSINESS_POOL };
