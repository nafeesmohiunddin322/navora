import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";

/** Admin management of promo codes: /api/admin/offers. */
export const adminOffersRouter = Router();

adminOffersRouter.use(requireAdmin);

const MODES = ["bus", "train", "air", "launch"];
const METHODS = ["card", "bkash", "nagad", "rocket"];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const offerSchema = z.object({
  code: z.string().trim().min(3, "At least 3 characters").max(30, "At most 30 characters")
    .regex(/^[A-Za-z0-9]+$/, "Letters and numbers only").transform((s) => s.toUpperCase()),
  badgeLabel: z.string().trim().min(1, "Required").max(30),
  title: z.string().trim().min(1, "Required").max(160),
  mode: z.enum(MODES).nullable().optional(),
  paymentMethod: z.enum(METHODS).nullable().optional(),
  discountType: z.enum(["flat", "percent"]),
  discountValue: z.coerce.number().positive("Must be more than 0"),
  maxDiscount: z.coerce.number().positive().nullable().optional(),
  minAmount: z.coerce.number().min(0).default(0),
  validFrom: isoDate.nullable().optional(),
  validUntil: isoDate.nullable().optional(),
  active: z.boolean().default(true),
}).refine((d) => d.discountType !== "percent" || d.discountValue <= 100,
          { message: "A percent discount can't exceed 100", path: ["discountValue"] })
  .refine((d) => !d.validFrom || !d.validUntil || d.validUntil >= d.validFrom,
          { message: "Must be on or after the start date", path: ["validUntil"] });

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    const named = issue.path.filter((p) => typeof p === "string");
    const key = named[named.length - 1] ?? "code";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const OFFER_SELECT = `
  SELECT o.id::text AS id, o.code, o.badge_label, o.title, o.mode, o.payment_method,
         o.discount_type, o.discount_value::float AS discount_value,
         o.max_discount::float AS max_discount, o.min_amount::float AS min_amount,
         to_char(o.valid_from,  'YYYY-MM-DD') AS valid_from,
         to_char(o.valid_until, 'YYYY-MM-DD') AS valid_until,
         o.is_active,
         (SELECT count(*) FROM bookings b
           WHERE b.offer_code = o.code AND b.status NOT IN ('cancelled', 'refunded'))::int AS times_used
    FROM offers o
`;

const toOffer = (row) => ({
  id: row.id,
  code: row.code,
  badgeLabel: row.badge_label,
  title: row.title,
  mode: row.mode,
  paymentMethod: row.payment_method,
  discountType: row.discount_type,
  discountValue: row.discount_value,
  maxDiscount: row.max_discount,
  minAmount: row.min_amount,
  validFrom: row.valid_from,
  validUntil: row.valid_until,
  active: row.is_active,
  timesUsed: row.times_used,
});

async function fetchOffer(id) {
  const { rows } = await query(`${OFFER_SELECT} WHERE o.id = $1`, [id]);
  return rows[0] ? toOffer(rows[0]) : null;
}

/* ── GET /api/admin/offers ──────────────────────────────────────────────── */

adminOffersRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(`${OFFER_SELECT} ORDER BY o.created_at DESC`);
    res.json({ offers: rows.map(toOffer) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/offers ─────────────────────────────────────────────── */

adminOffersRouter.post("/", async (req, res, next) => {
  const parsed = offerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the offer details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  try {
    const ins = await query(
      `INSERT INTO offers
         (code, badge_label, title, mode, payment_method, discount_type,
          discount_value, max_discount, min_amount, valid_from, valid_until, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING id`,
      [d.code, d.badgeLabel, d.title, d.mode || null, d.paymentMethod || null,
       d.discountType, d.discountValue, d.maxDiscount || null, d.minAmount,
       d.validFrom || null, d.validUntil || null, d.active]
    );
    res.status(201).json({ offer: await fetchOffer(ins.rows[0].id) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "That code is already in use", fields: { code: "Already in use" } });
    }
    next(err);
  }
});

/* ── PATCH /api/admin/offers/:id ────────────────────────────────────────── */
// { active } alone toggles the table's switch; anything else is the edit form.

adminOffersRouter.patch("/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad offer id" });

  const body = req.body ?? {};
  if (Object.keys(body).length === 1 && typeof body.active === "boolean") {
    try {
      const { rowCount } = await query("UPDATE offers SET is_active = $1 WHERE id = $2", [body.active, id]);
      if (!rowCount) return res.status(404).json({ error: "Offer not found" });
      return res.json({ offer: await fetchOffer(id) });
    } catch (err) {
      return next(err);
    }
  }

  const parsed = offerSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the offer details", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  try {
    const { rowCount } = await query(
      `UPDATE offers
          SET code=$2, badge_label=$3, title=$4, mode=$5, payment_method=$6,
              discount_type=$7, discount_value=$8, max_discount=$9, min_amount=$10,
              valid_from=$11, valid_until=$12, is_active=$13
        WHERE id=$1`,
      [id, d.code, d.badgeLabel, d.title, d.mode || null, d.paymentMethod || null,
       d.discountType, d.discountValue, d.maxDiscount || null, d.minAmount,
       d.validFrom || null, d.validUntil || null, d.active]
    );
    if (!rowCount) return res.status(404).json({ error: "Offer not found" });
    res.json({ offer: await fetchOffer(id) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "That code is already in use", fields: { code: "Already in use" } });
    }
    next(err);
  }
});

/* ── DELETE /api/admin/offers/:id ───────────────────────────────────────── */
// Offers aren't referenced by a foreign key from bookings (offer_code is a
// snapshot, not a link — see schema.sql), so deleting one never touches past
// bookings; it just stops being redeemable.

adminOffersRouter.delete("/:id", async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad offer id" });

  try {
    const { rowCount } = await query("DELETE FROM offers WHERE id = $1", [id]);
    if (!rowCount) return res.status(404).json({ error: "Offer not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
