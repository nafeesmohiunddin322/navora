/**
 * Seeds the nine demo journeys from the original frontend mock into real tables
 * and attaches them to one user's account.
 *
 *   npm run db:seed              → attaches to the first registered user
 *   npm run db:seed you@mail.com → attaches to that account
 *
 * Re-running replaces that user's demo bookings rather than duplicating them.
 *
 * About the dates: the mock trips were written for July 2026, which is now in
 * the past, so seeding them verbatim would leave the Upcoming tab empty. The
 * whole set is shifted by a constant number of days so the four upcoming trips
 * land just ahead of today and the rest stay behind it, keeping the original
 * spacing between journeys intact.
 */
import "dotenv/config";
import { pool, logDbTarget } from "../src/db.js";

/* ── Reference data, mirrored from the frontend mock ─────────────────────── */

const LOCATIONS = [
  { kind: "city",    name: "Dhaka",             city: "Dhaka" },
  { kind: "city",    name: "Chittagong",        city: "Chittagong" },
  { kind: "city",    name: "Rajshahi",          city: "Rajshahi" },
  { kind: "city",    name: "Sylhet",            city: "Sylhet" },
  { kind: "station", name: "Kamalapur (Dhaka)", city: "Dhaka" },
  { kind: "station", name: "Chattogram",        city: "Chittagong" },
  { kind: "station", name: "Rajshahi",          city: "Rajshahi" },
  { kind: "airport", name: "Hazrat Shahjalal International", city: "Dhaka",       code: "DAC" },
  { kind: "airport", name: "Shah Amanat International",      city: "Chittagong",  code: "CGP" },
  { kind: "airport", name: "Cox's Bazar Airport",            city: "Cox's Bazar", code: "CXB" },
  { kind: "ghat",    name: "Sadarghat (Dhaka)", city: "Dhaka" },
  { kind: "ghat",    name: "Barishal Ghat",     city: "Barishal" },
  { kind: "ghat",    name: "Hularhat Ghat",     city: "Pirojpur" },
];

const OPERATORS = [
  { name: "Green Line",                  mode: "bus",    rating: 4.8 },
  { name: "Shyamoli NR",                 mode: "bus",    rating: 4.9 },
  { name: "Hanif Enterprise",            mode: "bus",    rating: 4.6 },
  { name: "Bangladesh Railway",          mode: "train",  rating: 4.5 },
  { name: "Biman Bangladesh Airlines",   mode: "air",    rating: 4.5 },
  { name: "US-Bangla Airlines",          mode: "air",    rating: 4.4 },
  { name: "BIWTC",                       mode: "launch", rating: 4.1 },
];

/**
 * The nine journeys. `date` is the original mock date — the seeder shifts every
 * one of them by the same offset before inserting.
 */
const DEMO_TRIPS = [
  {
    ref: "NV-2026-81234", mode: "air", status: "confirmed", date: "2026-07-22",
    operator: "Biman Bangladesh Airlines",
    origin: ["airport", "Hazrat Shahjalal International"],
    destination: ["airport", "Shah Amanat International"],
    departure: "07:00", arrival: "08:05",
    fare: { code: "economy", label: "Economy", price: 3200, baggage: "20kg", refundable: true, capacity: 150 },
    seats: [{ label: "7A" }],
    paid: 3450, refundable: true, refundAmount: 3200, policyHours: 4,
  },
  {
    ref: "NV-2026-82001", mode: "train", status: "confirmed", date: "2026-07-25",
    operator: "Bangladesh Railway", vehicleName: "Subarna Express", vehicleNumber: "701/702",
    origin: ["station", "Kamalapur (Dhaka)"],
    destination: ["station", "Chattogram"],
    departure: "07:00", arrival: "13:20", operatingDays: "Not Fri",
    fare: { code: "snigdha", label: "Snigdha (AC)", price: 320, refundable: true, capacity: 60 },
    seats: [{ label: "3U (Upper)", coach: "B2" }],
    paid: 360, refundable: true, refundAmount: 252, policyHours: 4,
  },
  {
    ref: "NV-2026-83500", mode: "launch", status: "confirmed", date: "2026-07-28",
    operator: "BIWTC", vehicleName: "MV Kirtankhola-1",
    origin: ["ghat", "Sadarghat (Dhaka)"],
    destination: ["ghat", "Barishal Ghat"],
    departure: "18:00", arrival: "05:00", arrivalDayOffset: 1,
    fare: {
      code: "vip", label: "VIP Cabin", labelBn: "ভিআইপি কেবিন", price: 2800,
      unitLabel: "per cabin", refundable: true, capacity: 6,
      description: "Premium AC cabin on the upper deck. Private bathroom, TV, room service and river-facing window.",
      amenities: ["AC", "TV", "En-suite", "Room service", "Upper deck"],
    },
    seats: [{}],
    paid: 2840, refundable: true, refundAmount: 2240, policyHours: 6,
  },
  {
    ref: "NV-2026-84211", mode: "bus", status: "confirmed", date: "2026-07-30",
    operator: "Green Line",
    origin: ["city", "Dhaka"], destination: ["city", "Chittagong"],
    departure: "07:00", arrival: "14:15",
    amenities: ["WiFi", "Charging", "AC"],
    fare: { code: "ac", label: "AC", price: 480, refundable: true, capacity: 32 },
    seats: [{ label: "3A" }, { label: "3B" }],
    paid: 1000, refundable: true, refundAmount: 750, policyHours: 6,
  },
  {
    ref: "NV-2026-71001", mode: "bus", status: "confirmed", date: "2026-07-10",
    operator: "Shyamoli NR",
    origin: ["city", "Dhaka"], destination: ["city", "Rajshahi"],
    departure: "09:00", arrival: "16:00",
    amenities: ["WiFi", "AC", "Charging", "Snacks"],
    fare: { code: "ac_sleeper", label: "AC Sleeper", price: 650, refundable: false, capacity: 28 },
    seats: [{ label: "2C" }],
    paid: 690, refundable: false, refundAmount: 0, policyHours: 6,
  },
  {
    ref: "NV-2026-72388", mode: "train", status: "confirmed", date: "2026-07-05",
    operator: "Bangladesh Railway", vehicleName: "Ekota Express", vehicleNumber: "705/706",
    origin: ["station", "Kamalapur (Dhaka)"],
    destination: ["station", "Rajshahi"],
    departure: "07:40", arrival: "13:10",
    fare: { code: "shovon", label: "Shovon", price: 140, refundable: false, capacity: 100 },
    seats: [{ label: "4D", coach: "S3" }],
    paid: 185, refundable: false, refundAmount: 0, policyHours: 4,
  },
  {
    ref: "NV-2026-73920", mode: "air", status: "confirmed", date: "2026-07-01",
    operator: "US-Bangla Airlines",
    origin: ["airport", "Hazrat Shahjalal International"],
    destination: ["airport", "Cox's Bazar Airport"],
    departure: "10:00", arrival: "11:05",
    fare: { code: "economy", label: "Economy", price: 4200, baggage: "20kg", refundable: false, capacity: 150 },
    seats: [{ label: "12F" }],
    paid: 4470, refundable: false, refundAmount: 0, policyHours: 4,
  },
  {
    ref: "NV-2026-74100", mode: "launch", status: "confirmed", date: "2026-06-18",
    operator: "BIWTC", vehicleName: "Rocket (PS Ostrich)",
    origin: ["ghat", "Sadarghat (Dhaka)"],
    destination: ["ghat", "Hularhat Ghat"],
    departure: "17:30", arrival: "10:00", arrivalDayOffset: 1, operatingDays: "Wed, Sat",
    fare: {
      code: "single", label: "Single Cabin", labelBn: "এক বার্থ কেবিন", price: 800,
      unitLabel: "per cabin", refundable: false, capacity: 18,
      description: "Wood-panelled colonial-era cabin with period furnishings, porthole and ceiling fan.",
      amenities: ["Fan", "Heritage decor", "Porthole"],
    },
    seats: [{}],
    paid: 840, refundable: false, refundAmount: 0, policyHours: 6,
  },
  {
    ref: "NV-2026-65500", mode: "bus", status: "cancelled", date: "2026-06-03",
    operator: "Hanif Enterprise",
    origin: ["city", "Dhaka"], destination: ["city", "Sylhet"],
    departure: "08:30", arrival: "16:00",
    amenities: ["AC", "Charging"],
    fare: { code: "ac", label: "AC", price: 380, refundable: true, capacity: 36 },
    seats: [{ label: "5B" }],
    paid: 420, refundable: true, refundAmount: 315, policyHours: 6,
  },
];

/* ── Date rebasing ───────────────────────────────────────────────────────── */

const DAY = 86_400_000;
const ANCHOR = Date.parse("2026-07-22T00:00:00Z"); // earliest originally-upcoming trip

/** Shifts every mock date so the first upcoming trip sits 11 days from today. */
function buildShift() {
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return todayUtc + 11 * DAY - ANCHOR;
}

const shiftDate = (iso, shift) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + shift).toISOString().slice(0, 10);

/* ── Seeding ─────────────────────────────────────────────────────────────── */

logDbTarget("db:seed:demo");
const client = await pool.connect();

try {
  const targetEmail = (process.argv[2] ?? "").trim().toLowerCase();

  const userRes = targetEmail
    ? await client.query("SELECT id, full_name, email FROM users WHERE email = $1", [targetEmail])
    : await client.query("SELECT id, full_name, email FROM users ORDER BY id LIMIT 1");

  const user = userRes.rows[0];
  if (!user) {
    console.error(
      targetEmail
        ? `\n  ✗ No account found for ${targetEmail}\n`
        : "\n  ✗ No users yet — sign up through the app first, then re-run this.\n"
    );
    process.exit(1);
  }

  await client.query("BEGIN");

  // Locations ────────────────────────────────────────────────────────────────
  const locId = new Map();
  for (const l of LOCATIONS) {
    const { rows } = await client.query(
      `INSERT INTO locations (kind, code, name, city)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (kind, name) DO UPDATE SET code = EXCLUDED.code, city = EXCLUDED.city
       RETURNING id`,
      [l.kind, l.code ?? null, l.name, l.city ?? null]
    );
    locId.set(`${l.kind}:${l.name}`, rows[0].id);
  }

  // Operators ────────────────────────────────────────────────────────────────
  const opId = new Map();
  for (const o of OPERATORS) {
    const { rows } = await client.query(
      `INSERT INTO operators (name, mode, rating)
       VALUES ($1, $2, $3)
       ON CONFLICT (name, mode) DO UPDATE SET rating = EXCLUDED.rating
       RETURNING id`,
      [o.name, o.mode, o.rating]
    );
    opId.set(`${o.name}:${o.mode}`, rows[0].id);
  }

  // Clear this user's previous demo bookings so re-runs stay clean.
  const refs = DEMO_TRIPS.map((t) => t.ref);
  const { rowCount: cleared } = await client.query(
    "DELETE FROM bookings WHERE user_id = $1 AND ref = ANY($2)",
    [user.id, refs]
  );

  const shift = buildShift();

  for (const t of DEMO_TRIPS) {
    const originId = locId.get(`${t.origin[0]}:${t.origin[1]}`);
    const destId = locId.get(`${t.destination[0]}:${t.destination[1]}`);
    const operatorId = opId.get(`${t.operator}:${t.mode}`);

    // Route — matched on the operator + endpoints + departure time so a re-run
    // reuses the same row instead of piling up duplicates.
    let route = await client.query(
      `SELECT id FROM routes
        WHERE operator_id = $1 AND origin_id = $2 AND destination_id = $3 AND departure_time = $4`,
      [operatorId, originId, destId, t.departure]
    );
    if (route.rowCount === 0) {
      route = await client.query(
        `INSERT INTO routes
           (operator_id, mode, origin_id, destination_id, departure_time, arrival_time,
            arrival_day_offset, operating_days, vehicle_name, vehicle_number, amenities)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id`,
        [
          operatorId, t.mode, originId, destId, t.departure, t.arrival,
          t.arrivalDayOffset ?? 0, t.operatingDays ?? "Daily",
          t.vehicleName ?? null, t.vehicleNumber ?? null, t.amenities ?? [],
        ]
      );
    }
    const routeId = route.rows[0].id;

    // Fare class
    const f = t.fare;
    const fare = await client.query(
      `INSERT INTO fare_classes
         (route_id, code, label, label_bn, price, capacity, unit_label, baggage, refundable, description, amenities)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (route_id, code) DO UPDATE SET price = EXCLUDED.price
       RETURNING id`,
      [
        routeId, f.code, f.label, f.labelBn ?? null, f.price, f.capacity ?? 0,
        f.unitLabel ?? "per person", f.baggage ?? null, f.refundable,
        f.description ?? null, f.amenities ?? [],
      ]
    );
    const fareId = fare.rows[0].id;

    // Dated departure
    const travelDate = shiftDate(t.date, shift);
    const trip = await client.query(
      `INSERT INTO trips (route_id, travel_date)
       VALUES ($1, $2)
       ON CONFLICT (route_id, travel_date) DO UPDATE SET status = trips.status
       RETURNING id`,
      [routeId, travelDate]
    );
    const tripId = trip.rows[0].id;

    // Booking
    const booking = await client.query(
      `INSERT INTO bookings
         (ref, user_id, trip_id, status, total_amount, refundable, refund_amount,
          policy_hours, contact_name, contact_email, cancelled_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id`,
      [
        t.ref, user.id, tripId, t.status, t.paid, t.refundable, t.refundAmount,
        t.policyHours, user.full_name, user.email,
        t.status === "cancelled" ? new Date() : null,
      ]
    );
    const bookingId = booking.rows[0].id;

    for (const s of t.seats) {
      await client.query(
        `INSERT INTO booking_seats (booking_id, fare_class_id, seat_label, coach, unit_price, passenger_name)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [bookingId, fareId, s.label ?? null, s.coach ?? null, f.price, user.full_name]
      );
    }
  }

  await client.query("COMMIT");

  const counts = await client.query(
    `SELECT
       (SELECT count(*) FROM locations)  AS locations,
       (SELECT count(*) FROM operators)  AS operators,
       (SELECT count(*) FROM routes)     AS routes,
       (SELECT count(*) FROM fare_classes) AS fares,
       (SELECT count(*) FROM trips)      AS trips,
       (SELECT count(*) FROM bookings WHERE user_id = $1) AS bookings,
       (SELECT count(*) FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id WHERE b.user_id = $1) AS seats`,
    [user.id]
  );

  console.log(`\n  ✓ demo journeys attached to ${user.full_name} <${user.email}>`);
  if (cleared) console.log(`  ✓ replaced ${cleared} previous demo booking(s)`);
  console.log(`  ✓ dates shifted by ${Math.round(shift / DAY)} days so upcoming trips stay upcoming`);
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
