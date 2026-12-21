import { Router } from "express";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";

/**
 * Admin-wide view of every payment across every traveller and every mode:
 * /api/admin/payments. One row per payments record, joined back to its
 * booking for the passenger name and current booking status.
 *
 * The app's simulated checkout always records a payment as an immediate
 * 'success' — there's no pending/failed gateway callback to reflect — so a
 * transaction only ever shows something other than "Success" when the
 * booking behind it was later cancelled, which this reports as "Refunded"
 * (refund_amount already reflects the traveller's cancellation-policy cut).
 */
export const adminPaymentsRouter = Router();

adminPaymentsRouter.use(requireAdmin);

const PAYMENT_SELECT = `
  SELECT p.id::text                                   AS id,
         p.txn_ref                                     AS txn_ref,
         b.ref                                          AS booking_ref,
         b.contact_name                                 AS passenger,
         p.method,
         p.amount::float                                AS amount,
         CASE WHEN b.status = 'cancelled' THEN 'refunded' ELSE p.status END AS status,
         to_char(p.paid_at, 'FMDD Mon YYYY')            AS date,
         to_char(p.paid_at, 'HH12:MI AM')               AS time,
         p.paid_at
    FROM payments p
    JOIN bookings b ON b.id = p.booking_id
`;

const toPayment = (row) => ({
  id: row.id,
  txnRef: row.txn_ref,
  bookingRef: row.booking_ref,
  passenger: row.passenger,
  method: row.method,
  amount: row.amount,
  status: row.status,
  date: row.date,
  time: row.time,
});

/* ── GET /api/admin/payments ────────────────────────────────────────────── */

adminPaymentsRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(`${PAYMENT_SELECT} ORDER BY p.paid_at DESC`);
    res.json({ payments: rows.map(toPayment) });
  } catch (err) {
    next(err);
  }
});
