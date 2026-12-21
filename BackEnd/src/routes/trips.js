import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { notifyAdmins } from "../notify.js";

export const tripsRouter = Router();

tripsRouter.use(requireAuth);

/**
 * Everything the dashboard needs for one card, in the shape the existing
 * TripCard component already renders.
 *
 * Two things are deliberately computed here rather than stored:
 *   - `operator` — a train or launch shows its vessel name, a bus or flight
 *     shows the company, so it falls back from vehicle_name to the operator.
 *   - `from` / `to` — airports read "Dhaka (DAC)", everything else reads its
 *     plain name.
 */
const TRIP_SELECT = `
  SELECT
    b.id::text                                    AS id,
    b.ref,
    b.status                                      AS booking_status,
    b.total_amount::float                         AS paid,
    b.refundable,
    b.refund_amount::float                        AS "refundAmount",
    b.policy_hours                                AS "policyHours",
    r.mode,
    CASE WHEN r.mode IN ('train','launch')
         THEN COALESCE(r.vehicle_name, o.name) ELSE o.name END AS operator,
    CASE WHEN src.kind = 'airport'
         THEN src.city || ' (' || src.code || ')' ELSE src.name END AS "from",
    CASE WHEN dst.kind = 'airport'
         THEN dst.city || ' (' || dst.code || ')' ELSE dst.name END AS "to",
    to_char(t.travel_date, 'YYYY-MM-DD')          AS travel_date,
    to_char(t.travel_date, 'FMDD Mon YYYY')       AS date,
    to_char(r.departure_time, 'HH24:MI')          AS time,
    to_char(r.arrival_time,   'HH24:MI')          AS arrival,
    fc.label                                      AS class,
    fc.unit_label,
    (
      SELECT json_agg(json_build_object('label', bs.seat_label, 'coach', bs.coach)
                      ORDER BY bs.id)
        FROM booking_seats bs WHERE bs.booking_id = b.id
    )                                             AS seat_rows
  FROM bookings b
  JOIN trips     t   ON t.id  = b.trip_id
  JOIN routes    r   ON r.id  = t.route_id
  JOIN operators o   ON o.id  = r.operator_id
  JOIN locations src ON src.id = r.origin_id
  JOIN locations dst ON dst.id = r.destination_id
  JOIN LATERAL (
    SELECT fc.* FROM booking_seats bs
      JOIN fare_classes fc ON fc.id = bs.fare_class_id
     WHERE bs.booking_id = b.id LIMIT 1
  ) fc ON TRUE
  WHERE b.user_id = $1
`;

/**
 * Today's date in the server's own timezone. Using toISOString() here would ask
 * UTC instead, which in Bangladesh (UTC+6) rolls the day over six hours late.
 */
function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Renders the seat list the way each mode reads most naturally. Train seats
 * are stored coach-qualified ("S1 3A" — see bookings.js's train route for
 * why) so the coach prefix is stripped back off before re-adding it, or a
 * seat would print as "S1 · S1 3A".
 */
export function formatSeats(row) {
  const seats = row.seat_rows ?? [];
  if (row.unit_label === "per cabin") return `${row.class} × ${seats.length}`;

  return seats
    .map((s) => {
      if (!s.coach) return s.label;
      const bare = s.label?.startsWith(`${s.coach} `) ? s.label.slice(s.coach.length + 1) : s.label;
      return `${s.coach} · ${bare}`;
    })
    .filter(Boolean)
    .join(", ");
}

/**
 * The dashboard's three buckets aren't stored — a booking is confirmed or
 * cancelled, and whether it has already happened is a question about the date.
 */
function derivedStatus(row, today) {
  if (row.booking_status === "cancelled" || row.booking_status === "refunded") return "cancelled";
  return row.travel_date < today ? "completed" : "upcoming";
}

const toTripRecord = (row, today) => ({
  id: row.id,
  ref: row.ref,
  mode: row.mode,
  status: derivedStatus(row, today),
  operator: row.operator,
  from: row.from,
  to: row.to,
  date: row.date,
  time: row.time,
  arrival: row.arrival,
  class: row.class,
  seats: formatSeats(row),
  paid: row.paid,
  refundable: row.refundable,
  refundAmount: row.refundAmount,
  policyHours: row.policyHours,
});

/* ── GET /api/trips ─────────────────────────────────────────────────────── */

tripsRouter.get("/", async (req, res, next) => {
  try {
    const { rows } = await query(
      `${TRIP_SELECT} ORDER BY t.travel_date DESC, b.id DESC`,
      [req.auth.sub]
    );

    const today = localToday();
    const trips = rows.map((r) => toTripRecord(r, today));

    // The hero stat chips: cancelled journeys don't count toward lifetime spend.
    const stats = {
      total: trips.length,
      upcoming: trips.filter((t) => t.status === "upcoming").length,
      modesUsed: new Set(trips.map((t) => t.mode)).size,
      totalSpent: trips
        .filter((t) => t.status !== "cancelled")
        .reduce((sum, t) => sum + t.paid, 0),
    };

    res.json({ trips, stats });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/trips/:ref/cancel ────────────────────────────────────────── */

tripsRouter.post("/:ref/cancel", async (req, res, next) => {
  try {
    const owned = await query(
      `SELECT b.id, b.status, to_char(t.travel_date, 'YYYY-MM-DD') AS travel_date
         FROM bookings b JOIN trips t ON t.id = b.trip_id
        WHERE b.ref = $1 AND b.user_id = $2`,
      [req.params.ref, req.auth.sub]
    );
    const booking = owned.rows[0];

    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.status === "cancelled") {
      return res.status(409).json({ error: "This booking is already cancelled" });
    }

    const today = localToday();
    if (booking.travel_date < today) {
      return res.status(409).json({ error: "A journey that has already departed can't be cancelled" });
    }

    await query(
      "UPDATE bookings SET status = 'cancelled', cancelled_at = now() WHERE id = $1",
      [booking.id]
    );
    await notifyAdmins(query, "refund", `Booking ${req.params.ref} cancelled by the traveller`, req.params.ref);

    const { rows } = await query(`${TRIP_SELECT} AND b.id = $2`, [req.auth.sub, booking.id]);
    res.json({ trip: toTripRecord(rows[0], today) });
  } catch (err) {
    next(err);
  }
});
