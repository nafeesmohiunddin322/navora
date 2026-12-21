/**
 * Seeds the intercity train network: stations, one operator (Bangladesh
 * Railway), routes with their vehicle name/number, and up to five fare
 * classes per route.
 *
 *   npm run db:seed:train
 *
 * Departures themselves are NOT seeded - a route is a repeating timetable,
 * and the dated `trips` row for a given day is created on demand the first
 * time somebody searches that date (see src/routes/train.js).
 *
 * Safe to re-run: the operator, stations and routes are matched on their
 * natural keys.
 */
import "dotenv/config";
import { pool, logDbTarget } from "../src/db.js";

// "Kamalapur (Dhaka)" matches the station name db/seed-demo.js already used
// for Dhaka's rail terminus - keeping it identical here avoids seeding a
// second, differently-spelled location row for the same physical station.
const STATIONS = [
  { name: "Kamalapur (Dhaka)", code: "DAC" },
  { name: "Chattogram",        code: "CTG" },
  { name: "Sylhet",            code: "SYL" },
  { name: "Rajshahi",          code: "RJH" },
  { name: "Khulna",            code: "KHL" },
];

const OPERATOR = { name: "Bangladesh Railway", rating: 4.4 };

/**
 * [name, number, from, to, depart, arrive, days, classes]
 * classes: [code, label, price][] - the code drives which seat pool a class
 * draws from (train.js: only 'ac_berth' uses the berth coaches).
 */
const ROUTES = [
  ["Subarna Express",   "701/702", "Kamalapur (Dhaka)", "Chattogram", "07:00", "13:20", "Not Fri", [
    ["shovon", "Shovon", 165], ["snigdha", "Snigdha", 320], ["ac_chair", "AC Chair", 450],
    ["ac_berth", "AC Berth", 580], ["first_class", "1st Class", 680],
  ]],
  ["Mahanagar Provati",  "703/704", "Kamalapur (Dhaka)", "Chattogram", "15:30", "21:55", "Daily", [
    ["shovon", "Shovon", 165], ["snigdha", "Snigdha", 320], ["ac_berth", "AC Berth", 580],
  ]],
  ["Turna Nirjhar",      "741/742", "Kamalapur (Dhaka)", "Sylhet", "06:00", "11:45", "Daily", [
    ["shovon", "Shovon", 145], ["snigdha", "Snigdha", 290], ["ac_chair", "AC Chair", 400],
    ["ac_berth", "AC Berth", 520],
  ]],
  ["Parabat Express",    "709/710", "Kamalapur (Dhaka)", "Sylhet", "10:00", "15:40", "Not Wed", [
    ["shovon", "Shovon", 145], ["ac_berth", "AC Berth", 520],
  ]],
  ["Ekota Express",      "705/706", "Kamalapur (Dhaka)", "Rajshahi", "07:40", "13:10", "Daily", [
    ["shovon", "Shovon", 140], ["snigdha", "Snigdha", 280], ["ac_chair", "AC Chair", 380],
    ["ac_berth", "AC Berth", 500], ["first_class", "1st Class", 600],
  ]],
  ["Sundarban Express",  "725/726", "Kamalapur (Dhaka)", "Khulna", "06:20", "15:30", "Daily", [
    ["shovon", "Shovon", 215], ["snigdha", "Snigdha", 395], ["ac_berth", "AC Berth", 650],
  ]],
];

// Mirrors the shared coach pools in src/routes/train.js - used only to fill
// fare_classes.capacity, which isn't itself read for live availability.
const SEAT_CAPACITY = 5 * 10 * 4;   // 5 chair coaches x 10 rows x 4 cols
const BERTH_CAPACITY = 6 * 4 * 6;   // 6 berth coaches x 4 compartments x 6 berths
const capacityFor = (code) => (code === "ac_berth" ? BERTH_CAPACITY : SEAT_CAPACITY);

logDbTarget("db:seed:train");
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // Stations ----------------------------------------------------------------
  const stationId = new Map();
  for (const s of STATIONS) {
    const { rows } = await client.query(
      `INSERT INTO locations (kind, name, city, code) VALUES ('station', $1, $1, $2)
       ON CONFLICT (kind, name) DO UPDATE SET code = EXCLUDED.code
       RETURNING id`,
      [s.name, s.code]
    );
    stationId.set(s.name, rows[0].id);
  }

  // Operator ------------------------------------------------------------------
  const opRes = await client.query(
    `INSERT INTO operators (name, mode, rating) VALUES ($1, 'train', $2)
     ON CONFLICT (name, mode) DO UPDATE SET rating = EXCLUDED.rating
     RETURNING id`,
    [OPERATOR.name, OPERATOR.rating]
  );
  const operatorId = opRes.rows[0].id;

  // Routes + fare classes -----------------------------------------------------
  let created = 0, updated = 0;
  for (const [name, number, from, to, depart, arrive, days, classes] of ROUTES) {
    const found = await client.query(
      `SELECT id FROM routes
        WHERE operator_id = $1 AND origin_id = $2 AND destination_id = $3 AND departure_time = $4`,
      [operatorId, stationId.get(from), stationId.get(to), depart]
    );

    let routeId;
    if (found.rowCount === 0) {
      const ins = await client.query(
        `INSERT INTO routes
           (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
            arrival_day_offset, operating_days, vehicle_name, vehicle_number)
         VALUES ($1,'train',$2,$3,$4,$5,0,$6,$7,$8)
         RETURNING id`,
        [operatorId, stationId.get(from), stationId.get(to), depart, arrive, days, name, number]
      );
      routeId = ins.rows[0].id;
      created++;
    } else {
      routeId = found.rows[0].id;
      await client.query(
        `UPDATE routes SET arrival_time=$2, operating_days=$3, vehicle_name=$4, vehicle_number=$5
          WHERE id=$1`,
        [routeId, arrive, days, name, number]
      );
      updated++;
    }

    for (const [code, label, price] of classes) {
      await client.query(
        `INSERT INTO fare_classes (route_id, code, label, price, capacity, unit_label, refundable)
         VALUES ($1,$2,$3,$4,$5,'per person',TRUE)
         ON CONFLICT (route_id, code)
         DO UPDATE SET price = EXCLUDED.price, capacity = EXCLUDED.capacity, label = EXCLUDED.label`,
        [routeId, code, label, price, capacityFor(code)]
      );
    }
  }

  await client.query("COMMIT");

  const counts = await client.query(
    `SELECT (SELECT count(*) FROM operators WHERE mode='train') AS operators,
            (SELECT count(*) FROM routes    WHERE mode='train') AS routes,
            (SELECT count(*) FROM fare_classes fc JOIN routes r ON r.id=fc.route_id WHERE r.mode='train') AS fare_classes`
  );

  console.log(`\n  train network seeded - ${created} routes created, ${updated} updated`);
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
