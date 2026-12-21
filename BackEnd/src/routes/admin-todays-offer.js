import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAdmin } from "../middleware/auth.js";
import {
  handleTodaysOfferUpload,
  todaysOfferImageUrlFor,
  deleteTodaysOfferImage,
} from "../uploads.js";

/** Staff management of the Today's Offer popup: /api/admin/todays-offer. */
export const adminTodaysOfferRouter = Router();

adminTodaysOfferRouter.use(requireAdmin);

// The admin form uses <input type="datetime-local">, which submits
// "YYYY-MM-DDTHH:MM". Stored in a TIMESTAMPTZ and read back in the same shape
// so the value round-trips into the form unchanged. Seconds are accepted but
// never produced.
const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "Use a date and time");

const announcementSchema = z.object({
  title: z.string().trim().min(1, "Required").max(120, "At most 120 characters"),
  subtitle: z.string().trim().max(400, "At most 400 characters").nullable().optional(),
  code: z.string().trim().min(3, "At least 3 characters").max(30, "At most 30 characters")
    .regex(/^[A-Za-z0-9]+$/, "Letters and numbers only")
    .transform((s) => s.toUpperCase())
    .nullable().optional(),
  startsAt: localDateTime.nullable().optional(),
  endsAt: localDateTime.nullable().optional(),
  active: z.boolean().default(false),
}).refine((d) => !d.startsAt || !d.endsAt || d.endsAt >= d.startsAt,
          { message: "Must be after the start", path: ["endsAt"] });

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    const named = issue.path.filter((p) => typeof p === "string");
    const key = named[named.length - 1] ?? "title";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

// `live` is the question the admin table actually cares about: switched on is
// not the same as showing right now, because the date window can exclude it.
const ANNOUNCEMENT_SELECT = `
  SELECT t.id::text AS id, t.title, t.subtitle, t.image_url, t.code, t.is_active,
         to_char(t.starts_at, 'YYYY-MM-DD"T"HH24:MI') AS starts_at,
         to_char(t.ends_at,   'YYYY-MM-DD"T"HH24:MI') AS ends_at,
         (t.is_active
           AND (t.starts_at IS NULL OR t.starts_at <= now())
           AND (t.ends_at   IS NULL OR t.ends_at   >= now())) AS live
    FROM todays_offers t
`;

const toAnnouncement = (row) => ({
  id: row.id,
  title: row.title,
  subtitle: row.subtitle,
  imageUrl: row.image_url,
  code: row.code,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  active: row.is_active,
  live: row.live,
});

async function fetchAnnouncement(id) {
  const { rows } = await query(`${ANNOUNCEMENT_SELECT} WHERE t.id = $1`, [id]);
  return rows[0] ? toAnnouncement(rows[0]) : null;
}

/** Shared by every :id route — returns null once it has answered with a 400. */
function readId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Bad announcement id" });
    return null;
  }
  return id;
}

/* ── GET /api/admin/todays-offer ────────────────────────────────────────── */

adminTodaysOfferRouter.get("/", async (_req, res, next) => {
  try {
    const { rows } = await query(`${ANNOUNCEMENT_SELECT} ORDER BY t.created_at DESC, t.id DESC`);
    res.json({ offers: rows.map(toAnnouncement) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/todays-offer ───────────────────────────────────────── */

adminTodaysOfferRouter.post("/", async (req, res, next) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the announcement", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  try {
    const ins = await query(
      `INSERT INTO todays_offers (title, subtitle, code, starts_at, ends_at, is_active)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id`,
      [d.title, d.subtitle || null, d.code || null, d.startsAt || null, d.endsAt || null, d.active]
    );
    res.status(201).json({ offer: await fetchAnnouncement(ins.rows[0].id) });
  } catch (err) {
    next(err);
  }
});

/* ── PATCH /api/admin/todays-offer/:id ──────────────────────────────────── */
// { active } alone flips the table's switch; anything else is the edit form.
// Announcements are independent — several can be on at once and the popup
// pages through them — so this never touches any other row.

adminTodaysOfferRouter.patch("/:id", async (req, res, next) => {
  const id = readId(req, res);
  if (id === null) return;

  const body = req.body ?? {};
  if (Object.keys(body).length === 1 && typeof body.active === "boolean") {
    try {
      const { rowCount } = await query("UPDATE todays_offers SET is_active = $1 WHERE id = $2", [body.active, id]);
      if (!rowCount) return res.status(404).json({ error: "Announcement not found" });
      return res.json({ offer: await fetchAnnouncement(id) });
    } catch (err) {
      return next(err);
    }
  }

  const parsed = announcementSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Check the announcement", fields: fieldErrors(parsed.error) });
  }
  const d = parsed.data;

  try {
    const { rowCount } = await query(
      `UPDATE todays_offers
          SET title=$2, subtitle=$3, code=$4, starts_at=$5, ends_at=$6, is_active=$7
        WHERE id=$1`,
      [id, d.title, d.subtitle || null, d.code || null, d.startsAt || null, d.endsAt || null, d.active]
    );
    if (!rowCount) return res.status(404).json({ error: "Announcement not found" });
    res.json({ offer: await fetchAnnouncement(id) });
  } catch (err) {
    next(err);
  }
});

/* ── DELETE /api/admin/todays-offer/:id ─────────────────────────────────── */

adminTodaysOfferRouter.delete("/:id", async (req, res, next) => {
  const id = readId(req, res);
  if (id === null) return;

  try {
    // Read the image path back as the row goes, or the file is orphaned on disk.
    const { rows } = await query("DELETE FROM todays_offers WHERE id = $1 RETURNING image_url", [id]);
    if (!rows.length) return res.status(404).json({ error: "Announcement not found" });
    deleteTodaysOfferImage(rows[0].image_url);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/admin/todays-offer/:id/image ─────────────────────────────── */
// multer has already written the file by the time this runs, so a missing row
// or a failed update means cleaning up after ourselves before answering.

adminTodaysOfferRouter.post("/:id/image", handleTodaysOfferUpload, async (req, res, next) => {
  const id = readId(req, res);
  if (id === null) return;
  if (!req.file) {
    return res.status(400).json({ error: "No image received", fields: { image: "Choose an image" } });
  }

  const imageUrl = todaysOfferImageUrlFor(req.file.filename);
  try {
    // The subquery still sees the pre-UPDATE row, which is how the file being
    // replaced is identified for deletion.
    const { rows } = await query(
      `UPDATE todays_offers SET image_url = $1
        WHERE id = $2
       RETURNING (SELECT image_url FROM todays_offers WHERE id = $2) AS old_url`,
      [imageUrl, id]
    );
    if (!rows.length) {
      deleteTodaysOfferImage(imageUrl);
      return res.status(404).json({ error: "Announcement not found" });
    }
    deleteTodaysOfferImage(rows[0].old_url);
    res.json({ offer: await fetchAnnouncement(id) });
  } catch (err) {
    deleteTodaysOfferImage(imageUrl);
    next(err);
  }
});

/* ── DELETE /api/admin/todays-offer/:id/image ───────────────────────────── */

adminTodaysOfferRouter.delete("/:id/image", async (req, res, next) => {
  const id = readId(req, res);
  if (id === null) return;

  try {
    const { rows } = await query(
      `UPDATE todays_offers SET image_url = NULL
        WHERE id = $1
       RETURNING (SELECT image_url FROM todays_offers WHERE id = $1) AS old_url`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: "Announcement not found" });
    deleteTodaysOfferImage(rows[0].old_url);
    res.json({ offer: await fetchAnnouncement(id) });
  } catch (err) {
    next(err);
  }
});
