/**
 * Seeds the bus network: operators, city pairs, routes with seat layouts and
 * boarding points, and one fare class per route.
 *
 *   npm run db:seed:bus
 *
 * Departures themselves are NOT seeded. A route is a repeating timetable, so
 * the dated `trips` row for a given day is created on demand the first time
 * somebody searches that date (see src/routes/bus.js).
 *
 * Safe to re-run: operators and routes are matched on their natural keys.
 */
import "dotenv/config";
import { pool, logDbTarget } from "../src/db.js";

const CITIES = [
  "Dhaka", "Chittagong", "Sylhet", "Rajshahi", "Khulna", "Cox's Bazar", "Barisal",
];

const OPERATORS = [
  { name: "Green Line",       rating: 4.8, color: "#15803d" },
  { name: "Hanif Enterprise", rating: 4.6, color: "#1d4ed8" },
  { name: "Shyamoli NR",      rating: 4.9, color: "#7c3aed" },
  { name: "BRTC",             rating: 4.1, color: "#b45309" },
  { name: "National Travels", rating: 4.5, color: "#be123c" },
  { name: "SR Travels",       rating: 4.3, color: "#0e7490" },
  { name: "Ena Transport",    rating: 4.3, color: "#ea580c" },
  { name: "Soudia Coach",     rating: 4.2, color: "#0369a1" },
];

// Where each city's buses pick up and drop off.
const STOPS = {
  "Dhaka":       ["Sayedabad (Dhaka)", "Kamlapur (Dhaka)", "Moghbazar (Dhaka)", "Uttara (Dhaka)"],
  "Chittagong":  ["Dampara (Chittagong)", "Agrabad (Chittagong)", "New Market (Chittagong)", "Oxygen More (Chittagong)"],
  "Sylhet":      ["Kadamtoli (Sylhet)", "Humayun Rashid Chattar (Sylhet)", "South Surma (Sylhet)"],
  "Rajshahi":    ["Shiroil (Rajshahi)", "Rail Gate (Rajshahi)", "Court Station (Rajshahi)"],
  "Khulna":      ["Sonadanga (Khulna)", "Royal Mor (Khulna)", "Notun Rasta (Khulna)"],
  "Cox's Bazar": ["Kolatoli (Cox's Bazar)", "Bus Terminal (Cox's Bazar)", "Laboni Point (Cox's Bazar)"],
  "Barisal":     ["Nathullabad (Barisal)", "Rupatoli (Barisal)", "Launch Ghat (Barisal)"],
};

// A standard 2+2 coach: 8 rows of A B | C D.
const COACH_2_2 = { rows: 8, cols: ["A", "B", "C", "D"], aisleAfter: 2 };
// Sleepers run 2+1 with more legroom, so fewer seats across.
const COACH_2_1 = { rows: 8, cols: ["A", "B", "C"], aisleAfter: 2 };

/**
 * [operator, from, to, depart, arrive, type, price, amenities, express, overnight]
 * Fares and journey times follow the original frontend mock where they overlap.
 */
const ROUTES = [
  // Dhaka → Chittagong
  ["Green Line",       "Dhaka", "Chittagong", "07:00", "14:15", "AC",           480, ["WiFi","Charging","AC"],          true],
  ["Hanif Enterprise", "Dhaka", "Chittagong", "08:30", "15:45", "AC",           450, ["AC","Charging"],                 false],
  ["Shyamoli NR",      "Dhaka", "Chittagong", "09:00", "16:00", "AC Sleeper",   650, ["WiFi","AC","Charging","Snacks"], true],
  ["BRTC",             "Dhaka", "Chittagong", "10:30", "17:45", "Non-AC",       280, [],                                false],
  ["National Travels", "Dhaka", "Chittagong", "21:00", "04:15", "Semi-Sleeper", 520, ["AC","Charging"],                 false, true],
  ["SR Travels",       "Dhaka", "Chittagong", "22:30", "05:45", "AC",           420, ["WiFi","AC"],                     false, true],

  // Dhaka → Sylhet
  ["Green Line",       "Dhaka", "Sylhet", "07:30", "13:30", "AC",         420, ["WiFi","AC","Charging"], true],
  ["Hanif Enterprise", "Dhaka", "Sylhet", "08:30", "16:00", "AC",         380, ["AC","Charging"],        false],
  ["Ena Transport",    "Dhaka", "Sylhet", "11:00", "17:30", "Non-AC",     260, [],                       false],
  ["Shyamoli NR",      "Dhaka", "Sylhet", "23:00", "05:30", "AC Sleeper", 600, ["WiFi","AC","Snacks"],   false, true],

  // Dhaka → Rajshahi
  ["Shyamoli NR",      "Dhaka", "Rajshahi", "09:00", "16:00", "AC Sleeper",   650, ["WiFi","AC","Charging","Snacks"], true],
  ["National Travels", "Dhaka", "Rajshahi", "13:00", "20:00", "AC",           350, ["AC"],                            false],
  ["BRTC",             "Dhaka", "Rajshahi", "22:00", "05:00", "Non-AC",       240, [],                                false, true],

  // Dhaka → Khulna
  ["SR Travels",  "Dhaka", "Khulna", "22:30", "06:00", "AC",           520, ["WiFi","AC"],     false, true],
  ["Soudia Coach","Dhaka", "Khulna", "08:00", "15:30", "Semi-Sleeper", 450, ["AC","Charging"], false],

  // Dhaka → Cox's Bazar
  ["National Travels", "Dhaka", "Cox's Bazar", "21:00", "07:00", "AC Sleeper", 650, ["WiFi","AC","Charging","Snacks"], false, true],
  ["Green Line",       "Dhaka", "Cox's Bazar", "20:00", "06:30", "AC",         900, ["WiFi","AC","Charging"],          true,  true],
  ["Soudia Coach",     "Dhaka", "Cox's Bazar", "19:30", "06:00", "Semi-Sleeper",700,["AC"],                            false, true],

  // Dhaka → Barisal
  ["BRTC",             "Dhaka", "Barisal", "10:30", "16:00", "Non-AC", 280, [],      false],
  ["Hanif Enterprise", "Dhaka", "Barisal", "14:00", "19:30", "AC",     400, ["AC"],  false],

  // Chittagong → Cox's Bazar
  ["Hanif Enterprise", "Chittagong", "Cox's Bazar", "07:00", "11:00", "AC",     350, ["AC"],  false],
  ["Soudia Coach",     "Chittagong", "Cox's Bazar", "09:30", "13:30", "Non-AC", 250, [],      false],
];

const FARE_CODE = {
  "AC": "ac", "Non-AC": "non_ac", "AC Sleeper": "ac_sleeper", "Semi-Sleeper": "semi_sleeper",
};

logDbTarget("db:seed:bus");
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // Cities ───────────────────────────────────────────────────────────────────
  const cityId = new Map();
  for (const name of CITIES) {
    const { rows } = await client.query(
      `INSERT INTO locations (kind, name, city) VALUES ('city', $1, $1)
       ON CONFLICT (kind, name) DO UPDATE SET city = EXCLUDED.city
       RETURNING id`,
      [name]
    );
    cityId.set(name, rows[0].id);
  }

  // Operators ────────────────────────────────────────────────────────────────
  const opId = new Map();
  for (const o of OPERATORS) {
    const { rows } = await client.query(
      `INSERT INTO operators (name, mode, rating, brand_color) VALUES ($1, 'bus', $2, $3)
       ON CONFLICT (name, mode) DO UPDATE SET rating = EXCLUDED.rating, brand_color = EXCLUDED.brand_color
       RETURNING id`,
      [o.name, o.rating, o.color]
    );
    opId.set(o.name, rows[0].id);
  }

  // Routes + one fare class each ─────────────────────────────────────────────
  let created = 0, updated = 0;
  for (const [operator, from, to, depart, arrive, type, price, amenities, express, overnight] of ROUTES) {
    const layout = type.includes("Sleeper") && type !== "Semi-Sleeper" ? COACH_2_1 : COACH_2_2;
    const capacity = layout.rows * layout.cols.length;

    const found = await client.query(
      `SELECT id FROM routes
        WHERE operator_id = $1 AND origin_id = $2 AND destination_id = $3 AND departure_time = $4`,
      [opId.get(operator), cityId.get(from), cityId.get(to), depart]
    );

    let routeId;
    if (found.rowCount === 0) {
      const ins = await client.query(
        `INSERT INTO routes
           (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
            arrival_day_offset, operating_days, amenities, express, boarding_points,
            dropping_points, seat_layout)
         VALUES ($1,'bus',$2,$3,$4,$5,$6,'Daily',$7,$8,$9,$10,$11)
         RETURNING id`,
        [
          opId.get(operator), cityId.get(from), cityId.get(to), depart, arrive,
          overnight ? 1 : 0, amenities, !!express,
          STOPS[from], STOPS[to], JSON.stringify(layout),
        ]
      );
      routeId = ins.rows[0].id;
      created++;
    } else {
      routeId = found.rows[0].id;
      await client.query(
        `UPDATE routes SET arrival_time=$2, arrival_day_offset=$3, amenities=$4, express=$5,
                boarding_points=$6, dropping_points=$7, seat_layout=$8
          WHERE id=$1`,
        [routeId, arrive, overnight ? 1 : 0, amenities, !!express,
         STOPS[from], STOPS[to], JSON.stringify(layout)]
      );
      updated++;
    }

    await client.query(
      `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, refundable)
       VALUES ($1,$2,$3,$4,$5,'per person',TRUE)
       ON CONFLICT (route_id, code)
       DO UPDATE SET price = EXCLUDED.price, capacity = EXCLUDED.capacity, label = EXCLUDED.label`,
      [routeId, FARE_CODE[type], type, price, capacity]
    );
  }

  await client.query("COMMIT");

  const counts = await client.query(
    `SELECT (SELECT count(*) FROM operators WHERE mode='bus') AS operators,
            (SELECT count(*) FROM routes    WHERE mode='bus') AS routes,
            (SELECT count(DISTINCT (origin_id, destination_id)) FROM routes WHERE mode='bus') AS city_pairs`
  );

  console.log(`\n  ✓ bus network seeded — ${created} routes created, ${updated} updated`);
  console.table(counts.rows[0]);
  console.log();
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(`\n  ✗ ${err.code ?? "error"}: ${err.message}\n`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
