import { Router } from "express";
import { query } from "../db.js";

export const busRouter = Router();

/* ── Helpers ────────────────────────────────────────────────────────────── */

export function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The server's own clock as "HH:MM", for the same reason localToday() avoids
 *  toISOString() — Bangladesh is UTC+6, so UTC time would read hours late. */
export function localNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * A trip dated today isn't bookable once its departure time has passed, not
 * just once the calendar day has — someone searching at 8pm shouldn't still
 * be able to buy a 7am seat. Only compares against today; any other date is
 * settled by the plain date >= today check callers already do first.
 */
export function hasDeparted(travelDate, departureTime) {
  return travelDate === localToday() && departureTime <= localNow();
}

/** "07:00" + "14:15" → "7h 15m", accounting for journeys that land next day. */
export function duration(departure, arrival, dayOffset) {
  const [dh, dm] = departure.split(":").map(Number);
  const [ah, am] = arrival.split(":").map(Number);
  let mins = (ah * 60 + am) - (dh * 60 + dm) + (dayOffset ?? 0) * 24 * 60;
  if (mins < 0) mins += 24 * 60;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

/** Builds the seat map from the route's layout description. */
export function buildSeats(layout, taken) {
  const { rows, cols } = layout;
  const out = [];
  for (let r = 1; r <= rows; r++) {
    for (const col of cols) {
      const label = `${r}${col}`;
      out.push({
        id: label, label, row: r, col,
        status: taken.has(label) ? "reserved" : "available",
      });
    }
  }
  return out;
}

const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/* ── GET /api/bus/cities ────────────────────────────────────────────────── */
// Powers the From/To pickers — only cities that actually have bus routes.

busRouter.get("/cities", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT DISTINCT l.name
         FROM locations l
         JOIN routes    r  ON (r.origin_id = l.id OR r.destination_id = l.id)
         JOIN operators op ON op.id = r.operator_id
        WHERE r.mode = 'bus' AND r.is_active AND op.is_active
        ORDER BY l.name`
    );
    res.json({ cities: rows.map((r) => r.name) });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/bus/routes ─────────────────────────────────────────────────── */
// The full timetable, independent of any date — powers the "All Routes" browse
// page. Search (below) is what turns one of these into a bookable, dated trip.

busRouter.get("/routes", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT r.id::text                         AS id,
              op.name                            AS operator,
              op.rating::float                   AS rating,
              COALESCE(op.brand_color,'#12244A') AS color,
              o.name                             AS "from",
              d.name                             AS "to",
              fc.label                           AS type,
              fc.price::float                    AS price,
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset               AS day_offset,
              r.amenities,
              r.express
         FROM routes r
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE r.mode = 'bus' AND r.is_active AND op.is_active
        ORDER BY o.name, d.name, r.departure_time`
    );

    const routes = rows.map((r) => ({
      id: r.id,
      operator: r.operator,
      type: r.type,
      from: r.from,
      to: r.to,
      departure: r.departure,
      arrival: r.arrival,
      duration: duration(r.departure, r.arrival, r.day_offset),
      price: r.price,
      rating: r.rating ?? 0,
      amenities: r.amenities ?? [],
      color: r.color,
      express: r.express,
    }));

    res.json({ routes });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/bus/search?from&to&date ───────────────────────────────────── */

busRouter.get("/search", async (req, res, next) => {
  const from = String(req.query.from ?? "").trim();
  const to = String(req.query.to ?? "").trim();
  const date = String(req.query.date ?? "").trim();

  const fields = {};
  if (!from) fields.from = "Choose a departure city";
  if (!to) fields.to = "Choose a destination city";
  if (from && to && from.toLowerCase() === to.toLowerCase()) {
    fields.to = "Destination must differ from origin";
  }
  if (!isValidDate(date)) fields.date = "Choose a travel date";
  else if (date < localToday()) fields.date = "That date has already passed";

  if (Object.keys(fields).length) {
    return res.status(400).json({ error: "Check your search", fields });
  }

  try {
    // Routes are a repeating timetable; the dated departure is materialised the
    // first time anyone looks for that day.
    await query(
      `INSERT INTO trips (route_id, travel_date)
       SELECT r.id, $3::date
         FROM routes r
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o ON o.id = r.origin_id
         JOIN locations d ON d.id = r.destination_id
        WHERE r.mode = 'bus' AND r.is_active AND op.is_active
          AND lower(o.name) = lower($1) AND lower(d.name) = lower($2)
       ON CONFLICT (route_id, travel_date) DO NOTHING`,
      [from, to, date]
    );

    const { rows } = await query(
      `SELECT t.id::text                       AS id,
              op.name                          AS operator,
              op.rating::float                 AS rating,
              COALESCE(op.brand_color,'#12244A') AS color,
              fc.label                         AS type,
              fc.price::float                  AS price,
              fc.capacity,
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset             AS day_offset,
              r.amenities,
              r.express,
              (fc.capacity - (
                 SELECT count(*) FROM booking_seats bs
                  WHERE bs.trip_id = t.id AND NOT bs.released
              ))::int                          AS "seatsLeft"
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE t.travel_date = $3::date AND t.status = 'scheduled'
          AND r.mode = 'bus' AND r.is_active AND op.is_active
          AND lower(o.name) = lower($1) AND lower(d.name) = lower($2)
        ORDER BY r.departure_time`,
      [from, to, date]
    );

    const results = rows.map((r) => ({
      id: r.id,
      operator: r.operator,
      type: r.type,
      departure: r.departure,
      arrival: r.arrival,
      duration: duration(r.departure, r.arrival, r.day_offset),
      price: r.price,
      seatsLeft: Math.max(0, r.seatsLeft),
      rating: r.rating ?? 0,
      amenities: r.amenities ?? [],
      color: r.color,
      express: r.express,
    }));

    res.json({ from, to, date, results });
  } catch (err) {
    next(err);
  }
});

/* ── GET /api/bus/trips/:tripId ─────────────────────────────────────────── */
// The seat map plus everything the seat-selection screen renders.

busRouter.get("/trips/:tripId", async (req, res, next) => {
  const tripId = Number(req.params.tripId);
  if (!Number.isInteger(tripId)) return res.status(400).json({ error: "Bad trip id" });

  try {
    const { rows } = await query(
      `SELECT t.id::text  AS id,
              to_char(t.travel_date,'YYYY-MM-DD') AS date,
              op.name     AS operator,
              COALESCE(op.brand_color,'#12244A') AS color,
              op.rating::float AS rating,
              fc.id::text AS "fareClassId",
              fc.label    AS type,
              fc.price::float AS price,
              fc.capacity,
              o.name      AS "from",
              d.name      AS "to",
              to_char(r.departure_time,'HH24:MI') AS departure,
              to_char(r.arrival_time,'HH24:MI')   AS arrival,
              r.arrival_day_offset AS day_offset,
              r.amenities, r.express,
              r.boarding_points AS "boardingPoints",
              r.dropping_points AS "droppingPoints",
              r.seat_layout     AS layout
         FROM trips t
         JOIN routes    r  ON r.id  = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN locations o  ON o.id  = r.origin_id
         JOIN locations d  ON d.id  = r.destination_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'bus' AND r.is_active AND op.is_active`,
      [tripId]
    );
    const trip = rows[0];
    if (!trip) return res.status(404).json({ error: "That departure no longer exists" });
    if (hasDeparted(trip.date, trip.departure)) {
      return res.status(409).json({ error: "This bus has already departed" });
    }

    const takenRes = await query(
      "SELECT seat_label FROM booking_seats WHERE trip_id = $1 AND NOT released AND seat_label IS NOT NULL",
      [tripId]
    );
    const taken = new Set(takenRes.rows.map((r) => r.seat_label));

    const layout = trip.layout ?? { rows: 8, cols: ["A", "B", "C", "D"], aisleAfter: 2 };
    const seats = buildSeats(layout, taken);

    res.json({
      trip: {
        id: trip.id,
        date: trip.date,
        operator: trip.operator,
        color: trip.color,
        rating: trip.rating ?? 0,
        fareClassId: trip.fareClassId,
        type: trip.type,
        price: trip.price,
        from: trip.from,
        to: trip.to,
        departure: trip.departure,
        arrival: trip.arrival,
        duration: duration(trip.departure, trip.arrival, trip.day_offset),
        amenities: trip.amenities ?? [],
        express: trip.express,
        boardingPoints: trip.boardingPoints ?? [],
        droppingPoints: trip.droppingPoints ?? [],
        seatsLeft: Math.max(0, trip.capacity - taken.size),
      },
      layout,
      seats,
    });
  } catch (err) {
    next(err);
  }
});
