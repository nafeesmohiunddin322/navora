import { Router } from "express";
import { query } from "../db.js";

/**
 * The public read for the "Today's Offer" popup: /api/todays-offer.
 *
 * Returns every announcement that is switched on AND inside its date window,
 * in the order the popup cycles them. An empty list is a normal answer (200,
 * not 404) — "nothing running today" isn't an error, and the home page must
 * render identically whether or not staff have anything to say.
 */
export const todaysOfferRouter = Router();

const toPublicAnnouncement = (row) => ({
  id: row.id,
  title: row.title,
  subtitle: row.subtitle,
  imageUrl: row.image_url,
  code: row.code,
});

todaysOfferRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id::text AS id, title, subtitle, image_url, code
         FROM todays_offers
        WHERE is_active
          AND (starts_at IS NULL OR starts_at <= now())
          AND (ends_at   IS NULL OR ends_at   >= now())
        ORDER BY created_at DESC, id DESC`
    );
    res.json({ offers: rows.map(toPublicAnnouncement) });
  } catch (err) {
    next(err);
  }
});
