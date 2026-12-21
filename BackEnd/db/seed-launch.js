/**
 * Seeds the river launch network: ghats, launch operators, routes with their
 * vessel name, and up to four cabin classes per route.
 *
 *   npm run db:seed:launch
 *
 * Departures themselves are NOT seeded — a route is a repeating timetable,
 * and the dated `trips` row for a given day is created on demand the first
 * time somebody searches that date (see src/routes/launch.js).
 *
 * Safe to re-run: operators, ghats and routes are matched on their natural
 * keys.
 */
import "dotenv/config";
import { pool, logDbTarget } from "../src/db.js";

const GHATS = ["Sadarghat (Dhaka)", "Barishal Ghat", "Bhola Ghat", "Patuakhali Ghat", "Hularhat Ghat"];

const OPERATORS = [
  { name: "BIWTC",                 rating: 4.7, color: "#1565C0" },
  { name: "Sundarban Launch",      rating: 4.7, color: "#2e7d32" },
  { name: "Parabat Launch",        rating: 4.5, color: "#6A1B9A" },
  { name: "Korotoa Nodi Launch",   rating: 4.6, color: "#00695C" },
];

const CLASS_LABEL = { deck: "Deck", single: "Single Cabin", double: "Double Cabin", vip: "VIP Cabin" };
const CLASS_LABEL_BN = { deck: "ডেক", single: "এক বার্থ কেবিন", double: "দুই বার্থ কেবিন", vip: "ভিআইপি কেবিন" };
const CLASS_UNIT = { deck: "per person", single: "per cabin", double: "per cabin", vip: "per cabin" };

/**
 * [operator, vesselName, from, to, depart, arrive, days, classes]
 * classes: [code, price, capacity, description, amenities][]
 */
const ROUTES = [
  ["BIWTC", "MV Kirtankhola-1", "Sadarghat (Dhaka)", "Barishal Ghat", "18:00", "05:00", "Daily", [
    ["deck", 120, 200, "Open-air deck seating. Shared benches on the main deck with river views.", ["Open air", "River view"]],
    ["single", 650, 28, "Compact private cabin with one berth, a porthole window, fan and bedding included.", ["Fan", "Bedding", "Porthole", "Lock"]],
    ["double", 1100, 16, "Spacious cabin with two berths, suitable for couples or pairs. Fan, bedding and storage.", ["Fan", "2 Berths", "Bedding", "Porthole", "Lock"]],
    ["vip", 2800, 6, "Premium AC cabin on the upper deck. Private bathroom, TV, room service and river-facing window.", ["AC", "TV", "En-suite", "Room service", "Upper deck"]],
  ]],
  ["Sundarban Launch", "MV Sundarban-9", "Sadarghat (Dhaka)", "Barishal Ghat", "20:00", "06:30", "Daily", [
    ["deck", 100, 250, "Open-air deck seating. Fans along the railings and vendors on board.", ["Open air", "Vendors"]],
    ["single", 580, 32, "Private single berth cabin with overhead fan, reading light and window.", ["Fan", "Bedding", "Window"]],
    ["double", 1000, 20, "Two berths in a private cabin with fan, fresh linens and storage under each bunk.", ["Fan", "2 Berths", "Bedding", "Storage"]],
    ["vip", 2600, 4, "Deluxe upper-deck suite with AC, private bath and panoramic windows.", ["AC", "En-suite", "Panoramic view"]],
  ]],
  ["BIWTC", "Rocket (PS Ostrich)", "Sadarghat (Dhaka)", "Hularhat Ghat", "17:30", "10:00", "Wed, Sat", [
    ["deck", 150, 120, "Historic paddle-steamer open deck. A bucket-list river journey on a 100-year-old vessel.", ["Open air", "Heritage vessel"]],
    ["single", 800, 18, "Wood-panelled colonial-era cabin with period furnishings, porthole and ceiling fan.", ["Fan", "Heritage decor", "Porthole"]],
    ["double", 1400, 10, "Original double-berth cabin with antique fittings and a large river-view porthole.", ["Fan", "Antique decor", "Porthole"]],
    ["vip", 3500, 2, "Captain's-level first-class suite — brass fixtures, private bathroom and butler service.", ["Fan", "Butler", "En-suite", "First class"]],
  ]],
  ["Parabat Launch", "MV Parabat-11", "Sadarghat (Dhaka)", "Bhola Ghat", "19:00", "05:30", "Daily", [
    ["deck", 90, 300, "Wide open deck with ample space, river breeze and refreshment vendors.", ["Open air", "Vendors", "Space"]],
    ["single", 500, 40, "Neat single berth cabin with fan, pillow and blanket.", ["Fan", "Bedding"]],
    ["double", 900, 24, "Double berth cabin, ideal for families. Quiet interior deck position.", ["Fan", "2 Berths", "Bedding"]],
    ["vip", 2200, 6, "Upper-deck VIP room with AC, sofa, writing desk and private bathroom.", ["AC", "Sofa", "Desk", "En-suite"]],
  ]],
  ["Korotoa Nodi Launch", "MV Korotoa-3", "Sadarghat (Dhaka)", "Patuakhali Ghat", "20:30", "06:30", "Daily", [
    ["deck", 110, 280, "Main deck open seating with a night sky view over the river delta.", ["Open air", "Night river view"]],
    ["single", 520, 36, "Compact private berth with fan and luggage rack below the bunk.", ["Fan", "Luggage rack"]],
    ["double", 950, 18, "Comfortable double berth cabin with reading lamps and coat hooks.", ["Fan", "2 Berths", "Reading lamps"]],
    ["vip", 2400, 4, "Spacious AC VIP suite with private balcony access and river panorama.", ["AC", "Balcony", "Panoramic view"]],
  ]],
];

logDbTarget("db:seed:launch");
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // Ghats -----------------------------------------------------------------
  const ghatId = new Map();
  for (const name of GHATS) {
    const { rows } = await client.query(
      `INSERT INTO locations (kind, name, city) VALUES ('ghat', $1, $1)
       ON CONFLICT (kind, name) DO NOTHING
       RETURNING id`,
      [name]
    );
    if (rows[0]) {
      ghatId.set(name, rows[0].id);
    } else {
      const existing = await client.query(
        "SELECT id FROM locations WHERE kind = 'ghat' AND name = $1", [name]
      );
      ghatId.set(name, existing.rows[0].id);
    }
  }

  // Operators ---------------------------------------------------------------
  const operatorId = new Map();
  for (const o of OPERATORS) {
    const { rows } = await client.query(
      `INSERT INTO operators (name, mode, rating, brand_color) VALUES ($1, 'launch', $2, $3)
       ON CONFLICT (name, mode) DO UPDATE SET rating = EXCLUDED.rating, brand_color = EXCLUDED.brand_color
       RETURNING id`,
      [o.name, o.rating, o.color]
    );
    operatorId.set(o.name, rows[0].id);
  }

  // Routes + classes ----------------------------------------------------------
  let created = 0, updated = 0;
  for (const [operator, name, from, to, depart, arrive, days, classes] of ROUTES) {
    const opId = operatorId.get(operator);
    const found = await client.query(
      `SELECT id FROM routes
        WHERE operator_id = $1 AND origin_id = $2 AND destination_id = $3 AND departure_time = $4`,
      [opId, ghatId.get(from), ghatId.get(to), depart]
    );

    let routeId;
    if (found.rowCount === 0) {
      const ins = await client.query(
        `INSERT INTO routes
           (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
            arrival_day_offset, operating_days, vehicle_name)
         VALUES ($1,'launch',$2,$3,$4,$5,1,$6,$7)
         RETURNING id`,
        [opId, ghatId.get(from), ghatId.get(to), depart, arrive, days, name]
      );
      routeId = ins.rows[0].id;
      created++;
    } else {
      routeId = found.rows[0].id;
      await client.query(
        `UPDATE routes SET arrival_time=$2, operating_days=$3, vehicle_name=$4 WHERE id=$1`,
        [routeId, arrive, days, name]
      );
      updated++;
    }

    for (const [code, price, capacity, description, amenities] of classes) {
      await client.query(
        `INSERT INTO fare_classes (route_id, code, label, label_bn, price, capacity, unit_label, description, amenities, refundable)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE)
         ON CONFLICT (route_id, code)
         DO UPDATE SET price = EXCLUDED.price, capacity = EXCLUDED.capacity,
                       description = EXCLUDED.description, amenities = EXCLUDED.amenities`,
        [routeId, code, CLASS_LABEL[code], CLASS_LABEL_BN[code], price, capacity, CLASS_UNIT[code], description, amenities]
      );
    }
  }

  await client.query("COMMIT");

  const counts = await client.query(
    `SELECT (SELECT count(*) FROM operators WHERE mode='launch') AS operators,
            (SELECT count(*) FROM routes    WHERE mode='launch') AS routes,
            (SELECT count(*) FROM fare_classes fc JOIN routes r ON r.id=fc.route_id WHERE r.mode='launch') AS classes`
  );

  console.log(`\n  launch network seeded - ${created} routes created, ${updated} updated`);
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
