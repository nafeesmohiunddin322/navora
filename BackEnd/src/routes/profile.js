import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { handleAvatarUpload, saveAvatarUpload, deleteAvatarFile } from "../uploads.js";

export const profileRouter = Router();

profileRouter.use(requireAuth);

const BCRYPT_ROUNDS = 12;

/* ── Validation ─────────────────────────────────────────────────────────── */

// Email is deliberately absent. It is the account's login identifier, fixed at
// signup, so it is never accepted here — `.strip()` (zod's default) drops any
// email a caller sends rather than letting it reach the UPDATE.
const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  // The UI shows numbers as "+880 171 234 5678", so spaces and a leading + are
  // accepted and only the digits are checked.
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v === "" || /^(\+?880|0)1[3-9]\d{8}$/.test(v.replace(/[\s-]/g, "")),
            "Enter a valid Bangladeshi number, e.g. 01712345678")
    .optional(),
});

const passwordSchema = z
  .object({
    // Optional here, required below for anyone who already has a password:
    // a traveller who joined through Google is setting their first one.
    currentPassword: z.string().optional().default(""),
    newPassword: z.string().min(6, "New password must be at least 6 characters").max(72),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

const preferencesSchema = z.object({
  notifySms: z.boolean().optional(),
  notifyEmail: z.boolean().optional(),
  notifyOffers: z.boolean().optional(),
  theme: z.enum(["light", "dark"]).optional(),
  language: z.enum(["en", "bn"]).optional(),
});

function fieldErrors(err) {
  const out = {};
  for (const issue of err.issues) {
    const key = issue.path[0];
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

const publicUser = (row) => ({
  id: String(row.id),
  fullName: row.full_name,
  email: row.email,
  phone: row.phone,
  role: row.role,
  avatarUrl: row.avatar_url,
  createdAt: row.created_at,
  hasPassword: row.has_password,
});

const publicPrefs = (row) => ({
  notifySms: row.notify_sms,
  notifyEmail: row.notify_email,
  notifyOffers: row.notify_offers,
  theme: row.theme,
  language: row.language,
});

/* ── PATCH /api/profile ─────────────────────────────────────────────────── */

profileRouter.patch("/", async (req, res, next) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", fields: fieldErrors(parsed.error) });
  }
  const { fullName, phone } = parsed.data;

  try {
    const { rows } = await query(
      `UPDATE users SET full_name = $1, phone = $2
        WHERE id = $3
      RETURNING id, full_name, email, phone, role, avatar_url, created_at,
                password_hash IS NOT NULL AS has_password`,
      [fullName, phone || null, req.auth.sub]
    );
    if (!rows[0]) return res.status(404).json({ error: "User no longer exists" });
    res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/profile/avatar ───────────────────────────────────────────── */

profileRouter.post("/avatar", handleAvatarUpload, async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ error: "No image was uploaded", fields: { avatar: "Choose an image" } });
  }

  let newUrl = null;
  try {
    const prior = await query("SELECT avatar_url FROM users WHERE id = $1", [req.auth.sub]);
    if (!prior.rows[0]) return res.status(404).json({ error: "User no longer exists" });

    newUrl = await saveAvatarUpload(req.auth.sub, req.file);

    const { rows } = await query(
      `UPDATE users SET avatar_url = $1
        WHERE id = $2
      RETURNING id, full_name, email, phone, role, avatar_url, created_at,
                password_hash IS NOT NULL AS has_password`,
      [newUrl, req.auth.sub]
    );
    if (!rows[0]) {
      await deleteAvatarFile(newUrl);
      return res.status(404).json({ error: "User no longer exists" });
    }

    // Only after the DB commit succeeds — an old photo is still useful if
    // something above failed and the new one never got attached to the account.
    await deleteAvatarFile(prior.rows[0].avatar_url);

    res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    await deleteAvatarFile(newUrl);
    next(err);
  }
});

/* ── DELETE /api/profile/avatar ─────────────────────────────────────────── */

profileRouter.delete("/avatar", async (req, res, next) => {
  try {
    const prior = await query("SELECT avatar_url FROM users WHERE id = $1", [req.auth.sub]);
    if (!prior.rows[0]) return res.status(404).json({ error: "User no longer exists" });

    const { rows } = await query(
      `UPDATE users SET avatar_url = NULL
        WHERE id = $1
      RETURNING id, full_name, email, phone, role, avatar_url, created_at,
                password_hash IS NOT NULL AS has_password`,
      [req.auth.sub]
    );

    await deleteAvatarFile(prior.rows[0].avatar_url);
    res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/profile/password ─────────────────────────────────────────── */

profileRouter.post("/password", async (req, res, next) => {
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", fields: fieldErrors(parsed.error) });
  }
  const { currentPassword, newPassword } = parsed.data;

  try {
    const { rows } = await query("SELECT id, password_hash FROM users WHERE id = $1", [req.auth.sub]);
    const user = rows[0];
    if (!user) return res.status(404).json({ error: "User no longer exists" });

    if (user.password_hash) {
      if (!currentPassword) {
        return res.status(400).json({
          error: "Validation failed",
          fields: { currentPassword: "Current password is required" },
        });
      }
      const ok = await bcrypt.compare(currentPassword, user.password_hash);
      if (!ok) {
        return res.status(400).json({
          error: "Current password is incorrect",
          fields: { currentPassword: "This isn't your current password" },
        });
      }
    }

    // Re-using the existing password would silently look like success, so say so.
    if (user.password_hash && await bcrypt.compare(newPassword, user.password_hash)) {
      return res.status(400).json({
        error: "Choose a different password",
        fields: { newPassword: "This is already your current password" },
      });
    }

    const hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    const { rows: updated } = await query(
      `UPDATE users SET password_hash = $1, password_changed_at = now()
        WHERE id = $2
      RETURNING id, email, role`,
      [hash, user.id]
    );

    // Stamping password_changed_at invalidates every token issued before now —
    // including the one this request arrived with. Hand back a fresh one so the
    // person who just changed their password stays signed in here, while any
    // other session is logged out.
    res.json({ ok: true, token: signToken(updated[0]) });
  } catch (err) {
    next(err);
  }
});

/* ── GET / PATCH /api/profile/preferences ───────────────────────────────── */

profileRouter.get("/preferences", async (req, res, next) => {
  try {
    // Defaults are written on first read so the row always exists afterwards.
    const { rows } = await query(
      `INSERT INTO user_preferences (user_id) VALUES ($1)
       ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
       RETURNING *`,
      [req.auth.sub]
    );
    res.json({ preferences: publicPrefs(rows[0]) });
  } catch (err) {
    next(err);
  }
});

profileRouter.patch("/preferences", async (req, res, next) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", fields: fieldErrors(parsed.error) });
  }
  const p = parsed.data;

  try {
    const { rows } = await query(
      `INSERT INTO user_preferences (user_id, notify_sms, notify_email, notify_offers, theme, language)
       VALUES ($1, COALESCE($2, TRUE), COALESCE($3, TRUE), COALESCE($4, FALSE),
                   COALESCE($5, 'light'), COALESCE($6, 'en'))
       ON CONFLICT (user_id) DO UPDATE SET
         notify_sms    = COALESCE($2, user_preferences.notify_sms),
         notify_email  = COALESCE($3, user_preferences.notify_email),
         notify_offers = COALESCE($4, user_preferences.notify_offers),
         theme         = COALESCE($5, user_preferences.theme),
         language      = COALESCE($6, user_preferences.language),
         updated_at    = now()
       RETURNING *`,
      [
        req.auth.sub,
        p.notifySms ?? null,
        p.notifyEmail ?? null,
        p.notifyOffers ?? null,
        p.theme ?? null,
        p.language ?? null,
      ]
    );
    res.json({ preferences: publicPrefs(rows[0]) });
  } catch (err) {
    next(err);
  }
});

/* ── DELETE /api/profile ────────────────────────────────────────────────── */

profileRouter.delete("/", async (req, res, next) => {
  const password = String(req.body?.password ?? "");
  const confirmEmail = String(req.body?.confirmEmail ?? "").trim().toLowerCase();

  try {
    const { rows } = await query("SELECT id, email, password_hash, avatar_url FROM users WHERE id = $1", [req.auth.sub]);
    const user = rows[0];
    if (!user) return res.status(404).json({ error: "User no longer exists" });

    if (user.password_hash) {
      if (!password) {
        return res.status(400).json({
          error: "Password required",
          fields: { password: "Enter your password to confirm" },
        });
      }
      if (!(await bcrypt.compare(password, user.password_hash))) {
        return res.status(400).json({
          error: "Incorrect password",
          fields: { password: "That password doesn't match" },
        });
      }
    } else if (confirmEmail !== user.email) {
      // A Google-only account has no password to re-enter, so deleting it asks
      // for the account's email typed out — deliberate enough that a stray
      // click can't erase someone's booking history.
      return res.status(400).json({
        error: "Email confirmation required",
        fields: { confirmEmail: "Type your account email exactly to confirm" },
      });
    }

    // bookings and preferences cascade from the users row.
    await query("DELETE FROM users WHERE id = $1", [user.id]);
    await deleteAvatarFile(user.avatar_url);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
