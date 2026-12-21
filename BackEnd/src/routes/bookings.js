import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { hasDeparted } from "./bus.js";
import { poolFor as trainPoolFor } from "./train.js";
import { poolFor as airPoolFor } from "./air.js";
import { CLASS_PREFIX as LAUNCH_CLASS_PREFIX } from "./launch.js";
import { resolveOffer } from "./offers.js";
import { notifyAdmins } from "../notify.js";
import { getMaxSeatsPerBooking } from "../settings.js";
import { loadTicket } from "../ticket/load.js";
import { renderTicketPdf, ticketFilename } from "../ticket/pdf.js";
import { startTicketEmail, resendTicketEmail } from "../ticket/email.js";

export const bookingsRouter = Router();

bookingsRouter.use(requireAuth);

/** Fees are decided here, never trusted from the browser. */
export const FEES = { service: 40, convenience: 20 };
const CANCELLATION_FEE_PCT = 0.25;
const BUS_POLICY_HOURS = 6;
const TRAIN_POLICY_HOURS = 4;
const TRAIN_CANCELLATION_FEE_PCT = 0.30;
const AIR_POLICY_HOURS = 4;
const AIR_CANCELLATION_FEE_PCT = 0.20;

const bookingSchema = z.object({
  tripId: z.coerce.number().int().positive(),
  seats: z.array(z.string().trim().regex(/^\d{1,2}[A-F]$/, "Invalid seat"))
          .min(1, "Select at least one seat"),
  boardingPoint: z.string().trim().min(1, "Choose a boarding point").max(120),
  droppingPoint: z.string().trim().min(1, "Choose a dropping point").max(120),
  passenger: z.object({
    name: z.string().trim().min(2, "Passenger name is required").max(120),
    phone: z.string().trim()
      .refine((v) => /^(\+?880|0)1[3-9]\d{8}$/.test(v.replace(/[\s-]/g, "")),
              "Enter a valid Bangladeshi number"),
    email: z.string().trim().email("Enter a valid email").max(255).optional().or(z.literal("")),
  }),
  payMethod: z.enum(["card", "bkash", "nagad", "rocket"]),
  accountHint: z.string().trim().max(30).optional(),
  promoCode: z.string().trim().max(30).optional(),
});

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    // Paths can contain array indices ("seats", 0) and nesting ("passenger",
    // "phone"). Take the last *named* segment so the message lands on a field
    // the form actually renders, rather than on the number 0.
    const named = issue.path.filter((p) => typeof p === "string");
    const key = named[named.length - 1];
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

const ref = () => `NV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
const txnRef = () => `TXN-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;

/**
 * The admin-set limit on how many seats one booking may hold (Settings →
 * Platform → Max Seats / Booking). It lives in the database and is read on
 * every booking, so changing it takes effect at once — which is why it is
 * checked here rather than baked into the zod schemas, whose shape is fixed
 * when the server starts.
 *
 * Answers the request itself and returns true when the limit is exceeded.
 */
async function overSeatLimit(res, count) {
  const limit = await getMaxSeatsPerBooking();
  if (count <= limit) return false;
  res.status(400).json({
    error: "Check your booking details",
    fields: { seats: `You can book at most ${limit} seat${limit === 1 ? "" : "s"} at once` },
    maxSeatsPerBooking: limit,
  });
  return true;
}

/* ── POST /api/bookings/bus ─────────────────────────────────────────────── */

bookingsRouter.post("/bus", async (req, res, next) => {
  const parsed = bookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check your booking details", fields: fieldErrors(parsed.error) });
  }
  try { if (await overSeatLimit(res, parsed.data.seats.length)) return; } catch (err) { return next(err); }
  const { tripId, seats, boardingPoint, droppingPoint, passenger, payMethod, accountHint, promoCode } = parsed.data;

  const unique = [...new Set(seats)];
  if (unique.length !== seats.length) {
    return res.status(400).json({ error: "The same seat was selected twice" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const tripRes = await client.query(
      `SELECT t.id, to_char(t.travel_date,'YYYY-MM-DD') AS travel_date, t.status,
              to_char(r.departure_time,'HH24:MI') AS departure_time,
              fc.id AS fare_class_id, fc.price::float AS price, fc.capacity,
              r.seat_layout, r.boarding_points, r.dropping_points,
              r.is_active AS route_active, op.is_active AS operator_active
         FROM trips t
         JOIN routes r ON r.id = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN fare_classes fc ON fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'bus'
        FOR UPDATE OF t`,
      [tripId]
    );
    const trip = tripRes.rows[0];

    if (!trip) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "That departure no longer exists" });
    }
    if (trip.status !== "scheduled") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure has been cancelled" });
    }
    if (hasDeparted(trip.travel_date, trip.departure_time)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This bus has already departed" });
    }
    if (!trip.route_active || !trip.operator_active) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure is no longer available for booking" });
    }

    // Seat labels must exist in this coach's layout — no inventing seat "9Z".
    const layout = trip.seat_layout ?? { rows: 8, cols: ["A", "B", "C", "D"] };
    const valid = new Set();
    for (let r = 1; r <= layout.rows; r++) for (const c of layout.cols) valid.add(`${r}${c}`);
    const bogus = unique.filter((s) => !valid.has(s));
    if (bogus.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Seat ${bogus[0]} isn't on this bus` });
    }

    if (trip.boarding_points?.length && !trip.boarding_points.includes(boardingPoint)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Unknown boarding point", fields: { boardingPoint: "Choose a listed stop" } });
    }
    if (trip.dropping_points?.length && !trip.dropping_points.includes(droppingPoint)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Unknown dropping point", fields: { droppingPoint: "Choose a listed stop" } });
    }

    // The price comes from the fare class, never from the client.
    const seatTotal = trip.price * unique.length;

    // A promo code is re-resolved here, inside the same transaction, rather
    // than trusting whatever discount the payment page's preview computed —
    // that preview call has no side effects and its number is never charged.
    let discount = 0, offerCode = null;
    if (promoCode) {
      const resolved = await resolveOffer(client.query.bind(client),
        { code: promoCode, mode: "bus", amount: seatTotal, payMethod });
      if (resolved.error) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: resolved.error, fields: { promoCode: resolved.error } });
      }
      discount = resolved.discount;
      offerCode = resolved.offer.code;
    }

    const total = seatTotal - discount + FEES.service + FEES.convenience;

    const bookingRes = await client.query(
      `INSERT INTO bookings
         (ref, user_id, trip_id, status, total_amount, refundable, refund_amount,
          policy_hours, boarding_point, dropping_point, contact_name, contact_phone, contact_email,
          offer_code, discount_amount)
       VALUES ($1,$2,$3,'confirmed',$4,TRUE,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING id, ref`,
      [
        ref(), req.auth.sub, tripId, total,
        Math.round((seatTotal - discount) * (1 - CANCELLATION_FEE_PCT)),
        BUS_POLICY_HOURS, boardingPoint, droppingPoint,
        passenger.name, passenger.phone, passenger.email || null,
        offerCode, discount,
      ]
    );
    const booking = bookingRes.rows[0];

    // The unique index on (trip_id, seat_label) is what actually settles a race
    // between two people paying for the same seat — whoever commits second gets
    // a 23505 and is told which seat went.
    for (const label of unique) {
      try {
        await client.query(
          `INSERT INTO booking_seats
             (booking_id, trip_id, fare_class_id, seat_label, unit_price, passenger_name, passenger_phone)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [booking.id, tripId, trip.fare_class_id, label, trip.price, passenger.name, passenger.phone]
        );
      } catch (err) {
        if (err.code === "23505") {
          await client.query("ROLLBACK");
          return res.status(409).json({
            error: `Seat ${label} was just booked by someone else. Please pick another.`,
            takenSeat: label,
          });
        }
        throw err;
      }
    }

    const payRes = await client.query(
      `INSERT INTO payments (booking_id, txn_ref, method, amount, status, account_hint)
       VALUES ($1,$2,$3,$4,'success',$5)
       RETURNING txn_ref, method, amount::float, paid_at`,
      [booking.id, txnRef(), payMethod, total, accountHint || null]
    );

    const notify = client.query.bind(client);
    await notifyAdmins(notify, "new_booking", `New bus booking ${booking.ref} confirmed — ৳${total}`, booking.ref);
    await notifyAdmins(notify, "payment", `Payment received for ${booking.ref} — ৳${total} via ${payMethod}`, booking.ref);

    await client.query("COMMIT");

    // Paid and committed — only now is the ticket emailed. This answers at once
    // with where it is going and sends in the background; see ticket/email.js.
    const ticketEmail = await startTicketEmail(booking.ref);

    res.status(201).json({
      booking: {
        ref: booking.ref,
        ticketEmail,
        tripId: String(tripId),
        seats: unique,
        boardingPoint,
        droppingPoint,
        seatTotal,
        fees: FEES,
        offerCode,
        discount,
        total,
        payment: payRes.rows[0],
      },
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── POST /api/bookings/train ───────────────────────────────────────────── */

const trainBookingSchema = z.object({
  tripId: z.coerce.number().int().positive(),
  fareClassId: z.coerce.number().int().positive(),
  seats: z.array(z.object({
    coach: z.string().trim().regex(/^[A-Z]\d$/, "Invalid coach"),
    label: z.string().trim().regex(/^\d{1,2}(?:[A-D]|L|U|SL|SU)$/, "Invalid seat"),
  })).min(1, "Select at least one seat"),
  passenger: z.object({
    name: z.string().trim().min(2, "Passenger name is required").max(120),
    phone: z.string().trim()
      .refine((v) => /^(\+?880|0)1[3-9]\d{8}$/.test(v.replace(/[\s-]/g, "")),
              "Enter a valid Bangladeshi number"),
    email: z.string().trim().email("Enter a valid email").max(255).optional().or(z.literal("")),
  }),
  payMethod: z.enum(["card", "bkash", "nagad", "rocket"]),
  accountHint: z.string().trim().max(30).optional(),
  promoCode: z.string().trim().max(30).optional(),
});

bookingsRouter.post("/train", async (req, res, next) => {
  const parsed = trainBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check your booking details", fields: fieldErrors(parsed.error) });
  }
  try { if (await overSeatLimit(res, parsed.data.seats.length)) return; } catch (err) { return next(err); }
  const { tripId, fareClassId, seats, passenger, payMethod, accountHint, promoCode } = parsed.data;

  const unique = [...new Map(seats.map((s) => [`${s.coach} ${s.label}`, s])).values()];
  if (unique.length !== seats.length) {
    return res.status(400).json({ error: "The same seat was selected twice" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const tripRes = await client.query(
      `SELECT t.id, to_char(t.travel_date,'YYYY-MM-DD') AS travel_date, t.status,
              to_char(r.departure_time,'HH24:MI') AS departure_time,
              fc.id AS fare_class_id, fc.code, fc.price::float AS price,
              r.is_active AS route_active, op.is_active AS operator_active
         FROM trips t
         JOIN routes r ON r.id = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN fare_classes fc ON fc.id = $2 AND fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'train'
        FOR UPDATE OF t`,
      [tripId, fareClassId]
    );
    const trip = tripRes.rows[0];

    if (!trip) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "That departure or class no longer exists" });
    }
    if (trip.status !== "scheduled") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure has been cancelled" });
    }
    if (hasDeparted(trip.travel_date, trip.departure_time)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This train has already departed" });
    }
    if (!trip.route_active || !trip.operator_active) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure is no longer available for booking" });
    }

    // Seat labels must come from this class's own coach pool — no inventing a
    // berth coach for a chair-class booking or vice versa.
    const pool = trainPoolFor(trip.code);
    const bogus = unique.filter((s) => !pool.coaches.includes(s.coach));
    if (bogus.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Coach ${bogus[0].coach} isn't part of this class` });
    }

    const seatTotal = trip.price * unique.length;

    let discount = 0, offerCode = null;
    if (promoCode) {
      const resolved = await resolveOffer(client.query.bind(client),
        { code: promoCode, mode: "train", amount: seatTotal, payMethod });
      if (resolved.error) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: resolved.error, fields: { promoCode: resolved.error } });
      }
      discount = resolved.discount;
      offerCode = resolved.offer.code;
    }

    const total = seatTotal - discount + FEES.service + FEES.convenience;

    const bookingRes = await client.query(
      `INSERT INTO bookings
         (ref, user_id, trip_id, status, total_amount, refundable, refund_amount,
          policy_hours, contact_name, contact_phone, contact_email,
          offer_code, discount_amount)
       VALUES ($1,$2,$3,'confirmed',$4,TRUE,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id, ref`,
      [
        ref(), req.auth.sub, tripId, total,
        Math.round((seatTotal - discount) * (1 - TRAIN_CANCELLATION_FEE_PCT)),
        TRAIN_POLICY_HOURS, passenger.name, passenger.phone, passenger.email || null,
        offerCode, discount,
      ]
    );
    const booking = bookingRes.rows[0];

    // Same "first to pay wins" guarantee as bus: the label is coach-qualified
    // ("S2 4D") so the (trip_id, seat_label) unique index still catches a
    // race between two people paying for the same seat.
    for (const { coach, label } of unique) {
      const seatLabel = `${coach} ${label}`;
      try {
        await client.query(
          `INSERT INTO booking_seats
             (booking_id, trip_id, fare_class_id, coach, seat_label, unit_price, passenger_name, passenger_phone)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [booking.id, tripId, trip.fare_class_id, coach, seatLabel, trip.price, passenger.name, passenger.phone]
        );
      } catch (err) {
        if (err.code === "23505") {
          await client.query("ROLLBACK");
          return res.status(409).json({
            error: `Seat ${label} in coach ${coach} was just booked by someone else. Please pick another.`,
            takenSeat: seatLabel,
          });
        }
        throw err;
      }
    }

    const payRes = await client.query(
      `INSERT INTO payments (booking_id, txn_ref, method, amount, status, account_hint)
       VALUES ($1,$2,$3,$4,'success',$5)
       RETURNING txn_ref, method, amount::float, paid_at`,
      [booking.id, txnRef(), payMethod, total, accountHint || null]
    );

    const notify = client.query.bind(client);
    await notifyAdmins(notify, "new_booking", `New train booking ${booking.ref} confirmed — ৳${total}`, booking.ref);
    await notifyAdmins(notify, "payment", `Payment received for ${booking.ref} — ৳${total} via ${payMethod}`, booking.ref);

    await client.query("COMMIT");

    // Paid and committed — only now is the ticket emailed. This answers at once
    // with where it is going and sends in the background; see ticket/email.js.
    const ticketEmail = await startTicketEmail(booking.ref);

    res.status(201).json({
      booking: {
        ref: booking.ref,
        ticketEmail,
        tripId: String(tripId),
        seats: unique.map((s) => `${s.coach} ${s.label}`),
        seatTotal,
        fees: FEES,
        offerCode,
        discount,
        total,
        payment: payRes.rows[0],
      },
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── POST /api/bookings/air ─────────────────────────────────────────────── */

const airBookingSchema = z.object({
  tripId: z.coerce.number().int().positive(),
  fareClassId: z.coerce.number().int().positive(),
  seats: z.array(z.string().trim().regex(/^\d{1,2}[A-F]$/, "Invalid seat"))
          .min(1, "Select at least one seat"),
  passenger: z.object({
    name: z.string().trim().min(2, "Passenger name is required").max(120),
    phone: z.string().trim()
      .refine((v) => /^(\+?880|0)1[3-9]\d{8}$/.test(v.replace(/[\s-]/g, "")),
              "Enter a valid Bangladeshi number"),
    email: z.string().trim().email("Enter a valid email").max(255).optional().or(z.literal("")),
  }),
  payMethod: z.enum(["card", "bkash", "nagad", "rocket"]),
  accountHint: z.string().trim().max(30).optional(),
  promoCode: z.string().trim().max(30).optional(),
});

bookingsRouter.post("/air", async (req, res, next) => {
  const parsed = airBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check your booking details", fields: fieldErrors(parsed.error) });
  }
  try { if (await overSeatLimit(res, parsed.data.seats.length)) return; } catch (err) { return next(err); }
  const { tripId, fareClassId, seats, passenger, payMethod, accountHint, promoCode } = parsed.data;

  const unique = [...new Set(seats)];
  if (unique.length !== seats.length) {
    return res.status(400).json({ error: "The same seat was selected twice" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const tripRes = await client.query(
      `SELECT t.id, to_char(t.travel_date,'YYYY-MM-DD') AS travel_date, t.status,
              to_char(r.departure_time,'HH24:MI') AS departure_time,
              fc.id AS fare_class_id, fc.code, fc.price::float AS price,
              r.is_active AS route_active, op.is_active AS operator_active
         FROM trips t
         JOIN routes r ON r.id = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN fare_classes fc ON fc.id = $2 AND fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'air'
        FOR UPDATE OF t`,
      [tripId, fareClassId]
    );
    const trip = tripRes.rows[0];

    if (!trip) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "That flight or cabin no longer exists" });
    }
    if (trip.status !== "scheduled") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure has been cancelled" });
    }
    if (hasDeparted(trip.travel_date, trip.departure_time)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This flight has already departed" });
    }
    if (!trip.route_active || !trip.operator_active) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure is no longer available for booking" });
    }

    // Seat labels must come from this cabin's own row/column pool — no
    // picking a business-class seat for an economy fare or vice versa.
    const pool_ = airPoolFor(trip.code);
    const valid = new Set();
    for (let r = pool_.rows[0]; r <= pool_.rows[1]; r++) for (const c of pool_.cols) valid.add(`${r}${c}`);
    const bogus = unique.filter((s) => !valid.has(s));
    if (bogus.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Seat ${bogus[0]} isn't in this cabin` });
    }

    const seatTotal = trip.price * unique.length;

    let discount = 0, offerCode = null;
    if (promoCode) {
      const resolved = await resolveOffer(client.query.bind(client),
        { code: promoCode, mode: "air", amount: seatTotal, payMethod });
      if (resolved.error) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: resolved.error, fields: { promoCode: resolved.error } });
      }
      discount = resolved.discount;
      offerCode = resolved.offer.code;
    }

    const total = seatTotal - discount + FEES.service + FEES.convenience;

    const bookingRes = await client.query(
      `INSERT INTO bookings
         (ref, user_id, trip_id, status, total_amount, refundable, refund_amount,
          policy_hours, contact_name, contact_phone, contact_email,
          offer_code, discount_amount)
       VALUES ($1,$2,$3,'confirmed',$4,TRUE,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id, ref`,
      [
        ref(), req.auth.sub, tripId, total,
        Math.round((seatTotal - discount) * (1 - AIR_CANCELLATION_FEE_PCT)),
        AIR_POLICY_HOURS, passenger.name, passenger.phone, passenger.email || null,
        offerCode, discount,
      ]
    );
    const booking = bookingRes.rows[0];

    // Economy and business rows never overlap, so a plain seat label is
    // already unique per trip — no coach prefix needed here.
    for (const label of unique) {
      try {
        await client.query(
          `INSERT INTO booking_seats
             (booking_id, trip_id, fare_class_id, seat_label, unit_price, passenger_name, passenger_phone)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [booking.id, tripId, trip.fare_class_id, label, trip.price, passenger.name, passenger.phone]
        );
      } catch (err) {
        if (err.code === "23505") {
          await client.query("ROLLBACK");
          return res.status(409).json({
            error: `Seat ${label} was just booked by someone else. Please pick another.`,
            takenSeat: label,
          });
        }
        throw err;
      }
    }

    const payRes = await client.query(
      `INSERT INTO payments (booking_id, txn_ref, method, amount, status, account_hint)
       VALUES ($1,$2,$3,$4,'success',$5)
       RETURNING txn_ref, method, amount::float, paid_at`,
      [booking.id, txnRef(), payMethod, total, accountHint || null]
    );

    const notify = client.query.bind(client);
    await notifyAdmins(notify, "new_booking", `New flight booking ${booking.ref} confirmed — ৳${total}`, booking.ref);
    await notifyAdmins(notify, "payment", `Payment received for ${booking.ref} — ৳${total} via ${payMethod}`, booking.ref);

    await client.query("COMMIT");

    // Paid and committed — only now is the ticket emailed. This answers at once
    // with where it is going and sends in the background; see ticket/email.js.
    const ticketEmail = await startTicketEmail(booking.ref);

    res.status(201).json({
      booking: {
        ref: booking.ref,
        ticketEmail,
        tripId: String(tripId),
        seats: unique,
        seatTotal,
        fees: FEES,
        offerCode,
        discount,
        total,
        payment: payRes.rows[0],
      },
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── POST /api/bookings/launch ───────────────────────────────────────────── */

const LAUNCH_POLICY_HOURS = 6;
const LAUNCH_CANCELLATION_FEE_PCT = 0.25;
const launchBookingSchema = z.object({
  tripId: z.coerce.number().int().positive(),
  fareClassId: z.coerce.number().int().positive(),
  seats: z.array(z.string().trim().regex(/^[A-Za-z]+\d+$/, "Invalid seat"))
          .min(1, "Select at least one seat"),
  passenger: z.object({
    name: z.string().trim().min(2, "Passenger name is required").max(120),
    phone: z.string().trim()
      .refine((v) => /^(\+?880|0)1[3-9]\d{8}$/.test(v.replace(/[\s-]/g, "")),
              "Enter a valid Bangladeshi number"),
    email: z.string().trim().email("Enter a valid email").max(255).optional().or(z.literal("")),
  }),
  payMethod: z.enum(["card", "bkash", "nagad", "rocket"]),
  accountHint: z.string().trim().max(30).optional(),
  promoCode: z.string().trim().max(30).optional(),
});

bookingsRouter.post("/launch", async (req, res, next) => {
  const parsed = launchBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check your booking details", fields: fieldErrors(parsed.error) });
  }
  try { if (await overSeatLimit(res, parsed.data.seats.length)) return; } catch (err) { return next(err); }
  const { tripId, fareClassId, seats, passenger, payMethod, accountHint, promoCode } = parsed.data;

  const unique = [...new Set(seats)];
  if (unique.length !== seats.length) {
    return res.status(400).json({ error: "The same seat was selected twice" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const tripRes = await client.query(
      `SELECT t.id, to_char(t.travel_date,'YYYY-MM-DD') AS travel_date, t.status,
              to_char(r.departure_time,'HH24:MI') AS departure_time,
              fc.id AS fare_class_id, fc.code, fc.price::float AS price, fc.capacity,
              r.is_active AS route_active, op.is_active AS operator_active
         FROM trips t
         JOIN routes r ON r.id = t.route_id
         JOIN operators op ON op.id = r.operator_id
         JOIN fare_classes fc ON fc.id = $2 AND fc.route_id = r.id
        WHERE t.id = $1 AND r.mode = 'launch'
        FOR UPDATE OF t`,
      [tripId, fareClassId]
    );
    const trip = tripRes.rows[0];

    if (!trip) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "That departure or class no longer exists" });
    }
    if (trip.status !== "scheduled") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure has been cancelled" });
    }
    if (hasDeparted(trip.travel_date, trip.departure_time)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This launch has already departed" });
    }
    if (!trip.route_active || !trip.operator_active) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This departure is no longer available for booking" });
    }

    // Seat labels must come from this class's own numbered range — no
    // picking a VIP cabin number for a Deck fare or vice versa, and no
    // number past this route's configured capacity.
    const prefix = LAUNCH_CLASS_PREFIX[trip.code] ?? "U";
    const valid = new Set(Array.from({ length: trip.capacity }, (_, i) => `${prefix}${i + 1}`));
    const bogus = unique.filter((s) => !valid.has(s));
    if (bogus.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Seat ${bogus[0]} isn't in this class` });
    }

    const seatTotal = trip.price * unique.length;

    let discount = 0, offerCode = null;
    if (promoCode) {
      const resolved = await resolveOffer(client.query.bind(client),
        { code: promoCode, mode: "launch", amount: seatTotal, payMethod });
      if (resolved.error) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: resolved.error, fields: { promoCode: resolved.error } });
      }
      discount = resolved.discount;
      offerCode = resolved.offer.code;
    }

    const total = seatTotal - discount + FEES.service + FEES.convenience;

    const bookingRes = await client.query(
      `INSERT INTO bookings
         (ref, user_id, trip_id, status, total_amount, refundable, refund_amount,
          policy_hours, contact_name, contact_phone, contact_email,
          offer_code, discount_amount)
       VALUES ($1,$2,$3,'confirmed',$4,TRUE,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id, ref`,
      [
        ref(), req.auth.sub, tripId, total,
        Math.round((seatTotal - discount) * (1 - LAUNCH_CANCELLATION_FEE_PCT)),
        LAUNCH_POLICY_HOURS, passenger.name, passenger.phone, passenger.email || null,
        offerCode, discount,
      ]
    );
    const booking = bookingRes.rows[0];

    // The unique index on (trip_id, seat_label) settles a race between two
    // people paying for the same deck seat or cabin at once.
    for (const label of unique) {
      try {
        await client.query(
          `INSERT INTO booking_seats
             (booking_id, trip_id, fare_class_id, seat_label, unit_price, passenger_name, passenger_phone)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [booking.id, tripId, trip.fare_class_id, label, trip.price, passenger.name, passenger.phone]
        );
      } catch (err) {
        if (err.code === "23505") {
          await client.query("ROLLBACK");
          return res.status(409).json({
            error: `Seat ${label} was just booked by someone else. Please pick another.`,
            takenSeat: label,
          });
        }
        throw err;
      }
    }

    const payRes = await client.query(
      `INSERT INTO payments (booking_id, txn_ref, method, amount, status, account_hint)
       VALUES ($1,$2,$3,$4,'success',$5)
       RETURNING txn_ref, method, amount::float, paid_at`,
      [booking.id, txnRef(), payMethod, total, accountHint || null]
    );

    const notify = client.query.bind(client);
    await notifyAdmins(notify, "new_booking", `New launch booking ${booking.ref} confirmed — ৳${total}`, booking.ref);
    await notifyAdmins(notify, "payment", `Payment received for ${booking.ref} — ৳${total} via ${payMethod}`, booking.ref);

    await client.query("COMMIT");

    // Paid and committed — only now is the ticket emailed. This answers at once
    // with where it is going and sends in the background; see ticket/email.js.
    const ticketEmail = await startTicketEmail(booking.ref);

    res.status(201).json({
      booking: {
        ref: booking.ref,
        ticketEmail,
        tripId: String(tripId),
        seats: unique,
        seatTotal,
        fees: FEES,
        offerCode,
        discount,
        total,
        payment: payRes.rows[0],
      },
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

/* ── The ticket itself: PDF download and email resend ────────────────────── */

/**
 * Loads a booking's ticket for the signed-in traveller, or answers 404.
 * 404 rather than 403 for someone else's booking: refs are short and
 * guessable, and a 403 would confirm that a guessed ref exists.
 */
async function ownTicket(req, res) {
  const ticket = await loadTicket(req.params.ref);
  if (!ticket || ticket.userId !== String(req.auth.sub)) {
    res.status(404).json({ error: "Booking not found" });
    return null;
  }
  return ticket;
}

/* GET /api/bookings/:ref/ticket.pdf — the same PDF the email attaches. */
bookingsRouter.get("/:ref/ticket.pdf", async (req, res, next) => {
  try {
    const ticket = await ownTicket(req, res);
    if (!ticket) return;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${ticketFilename(ticket.ref)}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(renderTicketPdf(ticket));
  } catch (err) {
    next(err);
  }
});

/* One resend a minute per booking. The button is for "it never arrived",
   and without a floor it would also be a way to send someone's inbox
   hundreds of emails from our address. */
const RESEND_COOLDOWN_MS = 60_000;

/* POST /api/bookings/:ref/email-ticket — "email me my ticket" from My Trips. */
bookingsRouter.post("/:ref/email-ticket", async (req, res, next) => {
  try {
    const ticket = await ownTicket(req, res);
    if (!ticket) return;

    const since = ticket.emailedAt ? Date.now() - new Date(ticket.emailedAt).getTime() : Infinity;
    if (since < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - since) / 1000);
      return res.status(429).json({ error: `Ticket was just sent. Try again in ${wait}s.`, retryAfter: wait });
    }

    const result = await resendTicketEmail(ticket);
    if (result.status === "sent") return res.json({ sent: true, to: result.to });
    if (result.status === "disabled") {
      return res.status(503).json({ error: "Ticket emails aren't set up on this server yet." });
    }
    res.status(502).json({ error: "Couldn't send the email right now. Please try again shortly." });
  } catch (err) {
    next(err);
  }
});
