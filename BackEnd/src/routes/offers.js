import { Router } from "express";
import { query } from "../db.js";

export const offersRouter = Router();

const MODES = ["bus", "train", "air", "launch"];
const METHODS = ["card", "bkash", "nagad", "rocket"];

const toPublicOffer = (row) => ({
  id: row.id.toString(),
  code: row.code,
  badgeLabel: row.badge_label,
  title: row.title,
  mode: row.mode,
  paymentMethod: row.payment_method,
  discountType: row.discount_type,
  discountValue: Number(row.discount_value),
  maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
  minAmount: Number(row.min_amount),
  validUntil: row.valid_until,
});

/* ── GET /api/offers ─────────────────────────────────────────────────────── */
// Only what's actually redeemable right now — the homepage "Offers for you"
// section has nothing else to show.

offersRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, code, badge_label, title, mode, payment_method,
              discount_type, discount_value, max_discount, min_amount, valid_until
         FROM offers
        WHERE is_active
          AND (valid_from  IS NULL OR valid_from  <= CURRENT_DATE)
          AND (valid_until IS NULL OR valid_until >= CURRENT_DATE)
        -- Newest first: the homepage shows the first four, so a freshly added
        -- offer appears there at once. id breaks ties between offers created
        -- together (the seed script inserts all of its offers in one go).
        ORDER BY created_at DESC, id DESC`
    );
    res.json({ offers: rows.map(toPublicOffer) });
  } catch (err) {
    next(err);
  }
});

/**
 * Shared by the payment page's "Apply" preview and by bookings.js's own
 * server-side re-check at the moment of charge — the client's number is
 * never trusted, but the payment page still wants to show it before the
 * traveller commits.
 *
 * `queryFn` is anything callable as `queryFn(sql, params) => { rows }` — the
 * plain `query` helper from db.js for the preview endpoint below, or a
 * transaction client's own `.query` (bound) when called from inside a
 * booking's BEGIN/COMMIT in bookings.js.
 */
export async function resolveOffer(queryFn, { code, mode, amount, payMethod }) {
  if (!code) return { error: "Enter a promo code" };

  const { rows } = await queryFn(
    `SELECT id, code, title, mode, payment_method, discount_type,
            discount_value, max_discount, min_amount, is_active,
            valid_from, valid_until
       FROM offers WHERE code = $1`,
    [String(code).trim().toUpperCase()]
  );
  const offer = rows[0];
  if (!offer) return { error: "That promo code doesn't exist" };
  if (!offer.is_active) return { error: "That promo code is no longer active" };

  const today = new Date().toISOString().slice(0, 10);
  const validFrom  = offer.valid_from  ? offer.valid_from.toISOString().slice(0, 10)  : null;
  const validUntil = offer.valid_until ? offer.valid_until.toISOString().slice(0, 10) : null;
  if (validFrom && today < validFrom)  return { error: "That promo code isn't active yet" };
  if (validUntil && today > validUntil) return { error: "That promo code has expired" };

  if (offer.mode && offer.mode !== mode) {
    return { error: `${offer.code} only applies to ${offer.mode} bookings` };
  }
  if (offer.payment_method && offer.payment_method !== payMethod) {
    return { error: `${offer.code} only applies when paying with ${offer.payment_method}` };
  }
  const min = Number(offer.min_amount);
  if (amount < min) {
    return { error: `${offer.code} needs a fare of at least ৳${min.toLocaleString()}` };
  }

  const value = Number(offer.discount_value);
  const cap   = offer.max_discount === null ? null : Number(offer.max_discount);
  let discount = offer.discount_type === "percent" ? (amount * value) / 100 : value;
  if (cap !== null) discount = Math.min(discount, cap);
  discount = Math.min(Math.round(discount), amount);

  return { offer, discount };
}

/* ── POST /api/offers/apply ─────────────────────────────────────────────── */
// A preview only — has no side effects, so it doesn't need auth. The actual
// booking endpoints re-resolve the same code themselves before charging.

offersRouter.post("/apply", async (req, res, next) => {
  const { code, amount, payMethod } = req.body ?? {};
  const mode = String(req.body?.mode ?? "");
  const amt = Number(amount);

  if (!MODES.includes(mode)) return res.status(400).json({ error: "Bad mode" });
  if (!Number.isFinite(amt) || amt <= 0) return res.status(400).json({ error: "Bad amount" });
  if (payMethod && !METHODS.includes(payMethod)) return res.status(400).json({ error: "Bad payment method" });

  try {
    const result = await resolveOffer(query, { code, mode, amount: amt, payMethod });
    if (result.error) return res.status(400).json({ error: result.error });
    res.json({
      code: result.offer.code,
      title: result.offer.title,
      discount: result.discount,
      total: Math.max(0, amt - result.discount),
    });
  } catch (err) {
    next(err);
  }
});
