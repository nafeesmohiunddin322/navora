import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import multer from "multer";

const here = path.dirname(fileURLToPath(import.meta.url));

// Everything under here is served statically at /uploads (see server.js) and
// is otherwise untracked — user-uploaded content doesn't belong in git.
export const UPLOADS_DIR = path.join(here, "..", "uploads");
export const AVATARS_DIR = path.join(UPLOADS_DIR, "avatars");
export const TODAYS_OFFER_DIR = path.join(UPLOADS_DIR, "todays-offer");
mkdirSync(AVATARS_DIR, { recursive: true });
mkdirSync(TODAYS_OFFER_DIR, { recursive: true });

const MAX_AVATAR_BYTES = 3 * 1024 * 1024; // 3MB
const ALLOWED_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, AVATARS_DIR),
  filename: (req, file, cb) => {
    const ext = ALLOWED_TYPES[file.mimetype] ?? "jpg";
    // userId prefix makes a stale file for the same account easy to spot on
    // disk; the random suffix defeats browser/CDN caching on re-upload.
    cb(null, `${req.auth.sub}-${crypto.randomBytes(8).toString("hex")}.${ext}`);
  },
});

export const avatarUpload = multer({
  storage,
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_TYPES[file.mimetype]) {
      cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "avatar"));
      return;
    }
    cb(null, true);
  },
}).single("avatar");

/** The public path to store on the user row / hand back in API responses. */
export const avatarUrlFor = (filename) => `/uploads/avatars/${filename}`;

/** Best-effort cleanup — a missing or already-deleted file is not an error. */
export function deleteAvatarFile(avatarUrl) {
  if (!avatarUrl) return;
  const filename = path.basename(avatarUrl);
  const full = path.join(AVATARS_DIR, filename);
  if (existsSync(full)) {
    try { unlinkSync(full); } catch { /* not worth failing the request over */ }
  }
}

/**
 * Wraps avatarUpload so a bad file (too large, wrong type) reaches the client
 * as the same { error, fields } shape every other validation failure uses,
 * instead of an Express default HTML error page.
 */
export function handleAvatarUpload(req, res, next) {
  avatarUpload(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        error: "Image is too large",
        fields: { avatar: "Choose an image under 3MB" },
      });
    }
    if (err.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({
        error: "Unsupported file type",
        fields: { avatar: "Use a JPG, PNG or WEBP image" },
      });
    }
    next(err);
  });
}

/* ── Today's Offer banners ───────────────────────────────────────────────────
   Same machinery as avatars, with a roomier cap: these are wide banner images
   shown at the top of the popup, not 96px thumbnails. Only staff can reach
   the route that uses this, so the bigger limit isn't a public upload hole. */

const MAX_BANNER_BYTES = 5 * 1024 * 1024; // 5MB

const bannerStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, TODAYS_OFFER_DIR),
  filename: (req, file, cb) => {
    const ext = ALLOWED_TYPES[file.mimetype] ?? "jpg";
    // Named after the announcement, not the admin, so a stale file is easy to
    // match back to its row on disk.
    cb(null, `${req.params.id}-${crypto.randomBytes(8).toString("hex")}.${ext}`);
  },
});

const bannerUpload = multer({
  storage: bannerStorage,
  limits: { fileSize: MAX_BANNER_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_TYPES[file.mimetype]) {
      cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "image"));
      return;
    }
    cb(null, true);
  },
}).single("image");

/** The public path to store on the announcement row. */
export const todaysOfferImageUrlFor = (filename) => `/uploads/todays-offer/${filename}`;

/** Best-effort cleanup — a missing or already-deleted file is not an error. */
export function deleteTodaysOfferImage(imageUrl) {
  if (!imageUrl) return;
  const filename = path.basename(imageUrl);
  const full = path.join(TODAYS_OFFER_DIR, filename);
  if (existsSync(full)) {
    try { unlinkSync(full); } catch { /* not worth failing the request over */ }
  }
}

/** Same error-shape wrapper as handleAvatarUpload, for the same reason. */
export function handleTodaysOfferUpload(req, res, next) {
  bannerUpload(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        error: "Image is too large",
        fields: { image: "Choose an image under 5MB" },
      });
    }
    if (err.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({
        error: "Unsupported file type",
        fields: { image: "Use a JPG, PNG or WEBP image" },
      });
    }
    next(err);
  });
}
