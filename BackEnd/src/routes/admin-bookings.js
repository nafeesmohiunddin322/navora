import { Router } from "express";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import { notifyAdmins } from "../notify.js";

/**
 * Admin-wide view of every booking across every traveller and every mode:
 * /api/admin/bookings. Unlike GET /api/trips (the traveller's own "My Trips"
 * list), this has no user_id filter — it's the ops-desk view.
 */
export const adminBookingsRouter = Router();

adminBookingsRouter.use(requireAdmin);

/** Same reasoning as trips.js: operator reads as the vehicle name for train
 *  and launch, the company name for bus and air; airports show their code. */
const BOOKING_SELECT = `
  SELECT
    b.id::text                                    AS db_id,
    b.ref,
    b.status,
    b.total_amount::float                         AS amount,
    b.contact_name                                 AS passenger,
    r.mode,
    CASE WHEN r.mode IN ('train','launch')
         THEN COALESCE(r.vehicle_name, o.name) ELSE o.name END AS operator,
    CASE WHEN src.kind = 'airport'
         THEN src.city || ' (' || src.code || ')' ELSE src.name END AS "from",
    CASE WHEN dst.kind = 'airport'
         THEN dst.city || ' (' || dst.code || ')' ELSE dst.name END AS "to",
    to_char(t.travel_date, 'FMDD Mon YYYY')        AS date,
    to_char(r.departure_time, 'HH24:MI')           AS time,
    fc.label                                       AS class,
    fc.unit_label,
    b.created_at,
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
  WHERE TRUE
`;

/** Coach-qualified train seat labels ("S1 3A") were stored that way only to
 *  stay unique in a single index — see bookings.js train route — so the
 *  duplicate coach prefix is stripped back off before re-adding it for
 *  display, same as trips.js does for the traveller-facing list. */
function formatSeats(row) {
  const seats = row.seat_rows ?? [];
  if (row.unit_label === "per cabin") return `${row.class} × ${seats.length}`;
  if (!seats.length) return row.class;

  return seats
    .map((s) => {
      if (!s.coach) return s.label;
      const bare = s.label?.startsWith(`${s.coach} `) ? s.label.slice(s.coach.length + 1) : s.label;
      return `${s.coach} ${bare}`;
    })
    .filter(Boolean)
    .join(", ");
}

const toBooking = (row) => ({
  id: row.ref,
  passenger: row.passenger,
  mode: row.mode,
  operator: row.operator,
  from: row.from,
  to: row.to,
  date: row.date,
  time: row.time,
  class: row.class,
  seatClass: formatSeats(row),
  amount: row.amount,
  status: row.status,
});

/* ── GET /api/admin/bookings ────────────────────────────────────────────── */

adminBookingsRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(`${BOOKING_SELECT} ORDER BY b.created_at DESC`);
    res.json({ bookings: rows.map(toBooking) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/bookings/:ref/cancel ───────────────────────────────── */
// An admin override: unlike the traveller's own cancellation (GET /api/trips
// POST /:ref/cancel), this isn't scoped to one user_id and doesn't refuse a
// departed trip — support staff cancelling after the fact (a no-show refund,
// an operator dispute) is exactly the case self-service cancellation exists
// to prevent for travellers, not admins.

adminBookingsRouter.post("/:ref/cancel", async (req, res, next) => {
  try {
    const owned = await query("SELECT id, status FROM bookings WHERE ref = $1", [req.params.ref]);
    const booking = owned.rows[0];
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.status === "cancelled") {
      return res.status(409).json({ error: "This booking is already cancelled" });
    }

    await query(
      "UPDATE bookings SET status = 'cancelled', cancelled_at = now() WHERE id = $1",
      [booking.id]
    );
    await notifyAdmins(query, "refund", `Booking ${req.params.ref} cancelled — refund processed`, req.params.ref);

    const { rows } = await query(`${BOOKING_SELECT} AND b.id = $1`, [booking.id]);
    res.json({ booking: toBooking(rows[0]) });
  } catch (err) {
    next(err);
  }
});
