/**
 * Seeds the domestic flight network: airports, airlines, routes with their
 * flight number/aircraft, and an economy/business cabin per route.
 *
 *   npm run db:seed:air
 *
 * Departures themselves are NOT seeded — a route is a repeating timetable,
 * and the dated `trips` row for a given day is created on demand the first
 * time somebody searches that date (see src/routes/air.js).
 *
 * Safe to re-run: airports, airlines and routes are matched on their natural
 * keys.
 */
import "dotenv/config";
import { pool, logDbTarget } from "../src/db.js";

const AIRPORTS = [
  { city: "Dhaka",        code: "DAC", name: "Hazrat Shahjalal International" },
  { city: "Chittagong",   code: "CGP", name: "Shah Amanat International" },
  { city: "Sylhet",       code: "ZYL", name: "Osmani International" },
  { city: "Cox's Bazar",  code: "CXB", name: "Cox's Bazar Airport" },
  { city: "Jessore",      code: "JSR", name: "Jessore Airport" },
];

const OPERATORS = [
  { name: "Biman Bangladesh Airlines", rating: 4.5, color: "#0066B3" },
  { name: "US-Bangla Airlines",        rating: 4.4, color: "#C41E3A" },
  { name: "NovoAir",                   rating: 4.3, color: "#1565C0" },
  { name: "Air Astra",                 rating: 4.6, color: "#00838F" },
];

/**
 * [operator, from, to, flightNumber, aircraft, depart, arrive, cabins]
 * cabins: [code, price, baggage, refundable][]
 */
const ROUTES = [
  ["Biman Bangladesh Airlines", "Dhaka", "Chittagong", "BG 701", "Boeing 737-800", "07:00", "08:05", [
    ["economy", 3200, "20kg", true], ["business", 9800, "40kg", true],
  ]],
  ["US-Bangla Airlines", "Dhaka", "Chittagong", "BS 141", "ATR 72-600", "09:30", "10:35", [
    ["economy", 2800, "20kg", false], ["business", 7500, "40kg", true],
  ]],
  ["NovoAir", "Dhaka", "Chittagong", "VQ 821", "ATR 72-500", "13:00", "14:10", [
    ["economy", 2600, "15kg", false],
  ]],
  ["Biman Bangladesh Airlines", "Dhaka", "Sylhet", "BG 601", "De Havilland Dash 8", "08:00", "09:00", [
    ["economy", 3800, "20kg", true], ["business", 11000, "40kg", true],
  ]],
  ["Air Astra", "Dhaka", "Sylhet", "KY 211", "ATR 72-600", "11:30", "12:35", [
    ["economy", 3500, "20kg", true],
  ]],
  ["US-Bangla Airlines", "Dhaka", "Cox's Bazar", "BS 271", "Boeing 737-800", "10:00", "11:05", [
    ["economy", 4200, "20kg", false], ["business", 13000, "40kg", true],
  ]],
];

// Mirrors the shared cabin pools in src/routes/air.js — used only to fill
// fare_classes.capacity, which isn't itself read for live availability.
const ECONOMY_CAPACITY = (20 - 5 + 1) * 6;   // rows 5-20, A-F
const BUSINESS_CAPACITY = (4 - 1 + 1) * 4;   // rows 1-4, A/B/D/F
const capacityFor = (code) => (code === "business" ? BUSINESS_CAPACITY : ECONOMY_CAPACITY);
const CABIN_LABEL = { economy: "Economy", business: "Business" };

logDbTarget("db:seed:air");
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // Airports ------------------------------------------------------------------
  const airportId = new Map();
  for (const a of AIRPORTS) {
    const { rows } = await client.query(
      `INSERT INTO locations (kind, name, city, code) VALUES ('airport', $1, $2, $3)
       ON CONFLICT (kind, name) DO UPDATE SET city = EXCLUDED.city, code = EXCLUDED.code
       RETURNING id`,
      [a.name, a.city, a.code]
    );
    airportId.set(a.city, rows[0].id);
  }

  // Airlines --------------------------------------------------------------------
  const operatorId = new Map();
  for (const o of OPERATORS) {
    const { rows } = await client.query(
      `INSERT INTO operators (name, mode, rating, brand_color) VALUES ($1, 'air', $2, $3)
       ON CONFLICT (name, mode) DO UPDATE SET rating = EXCLUDED.rating, brand_color = EXCLUDED.brand_color
       RETURNING id`,
      [o.name, o.rating, o.color]
    );
    operatorId.set(o.name, rows[0].id);
  }

  // Routes + cabins -----------------------------------------------------------
  let created = 0, updated = 0;
  for (const [operator, from, to, flightNumber, aircraft, depart, arrive, cabins] of ROUTES) {
    const opId = operatorId.get(operator);
    const found = await client.query(
      `SELECT id FROM routes
        WHERE operator_id = $1 AND origin_id = $2 AND destination_id = $3 AND departure_time = $4`,
      [opId, airportId.get(from), airportId.get(to), depart]
    );

    let routeId;
    if (found.rowCount === 0) {
      const ins = await client.query(
        `INSERT INTO routes
           (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
            arrival_day_offset, operating_days, vehicle_name, vehicle_number)
         VALUES ($1,'air',$2,$3,$4,$5,0,'Daily',$6,$7)
         RETURNING id`,
        [opId, airportId.get(from), airportId.get(to), depart, arrive, aircraft, flightNumber]
      );
      routeId = ins.rows[0].id;
      created++;
    } else {
      routeId = found.rows[0].id;
      await client.query(
        `UPDATE routes SET arrival_time = $2, vehicle_name = $3, vehicle_number = $4 WHERE id = $1`,
        [routeId, arrive, aircraft, flightNumber]
      );
      updated++;
    }

    for (const [code, price, baggage, refundable] of cabins) {
      await client.query(
        `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, baggage, refundable)
         VALUES ($1,$2,$3,$4,$5,'per person',$6,$7)
         ON CONFLICT (route_id, code)
         DO UPDATE SET price = EXCLUDED.price, capacity = EXCLUDED.capacity,
                       baggage = EXCLUDED.baggage, refundable = EXCLUDED.refundable`,
        [routeId, code, CABIN_LABEL[code], price, capacityFor(code), baggage, refundable]
      );
    }
  }

  await client.query("COMMIT");

  const counts = await client.query(
    `SELECT (SELECT count(*) FROM operators WHERE mode='air') AS airlines,
            (SELECT count(*) FROM routes    WHERE mode='air') AS routes,
            (SELECT count(*) FROM fare_classes fc JOIN routes r ON r.id=fc.route_id WHERE r.mode='air') AS cabins`
  );

  console.log(`\n  flight network seeded - ${created} routes created, ${updated} updated`);
  console.table(counts.rows[0]);
  console.log();
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(`\n  ${err.code ?? "error"}: ${err.message}\n`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
