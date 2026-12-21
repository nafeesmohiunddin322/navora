import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { put, del } from "@vercel/blob";
import { config, isVercel } from "./config.js";

const here = path.dirname(fileURLToPath(import.meta.url));

// Local fallback directory — served statically at /uploads in local dev only.
// Directories are created lazily on first local write so Vercel's read-only
// deployment filesystem never throws EROFS at module import.
export const UPLOADS_DIR = path.join(here, "..", "uploads");
export const AVATARS_DIR = path.join(UPLOADS_DIR, "avatars");
export const TODAYS_OFFER_DIR = path.join(UPLOADS_DIR, "todays-offer");

export const useBlobStorage = Boolean(config.blob.token);

const MAX_AVATAR_BYTES = 3 * 1024 * 1024; // 3MB
// 4MB keeps multipart payloads safely under Vercel's 4.5MB Function body limit.
const MAX_BANNER_BYTES = 4 * 1024 * 1024; // 4MB
const ALLOWED_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const memoryStorage = multer.memoryStorage();

export const avatarUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_TYPES[file.mimetype]) {
      cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "avatar"));
      return;
    }
    cb(null, true);
  },
}).single("avatar");

const bannerUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_BANNER_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_TYPES[file.mimetype]) {
      cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "image"));
      return;
    }
    cb(null, true);
  },
}).single("image");

function buildFilename(prefix, mimetype) {
  const ext = ALLOWED_TYPES[mimetype] ?? "jpg";
  return `${prefix}-${crypto.randomBytes(8).toString("hex")}.${ext}`;
}

async function saveImage({ folder, localDir, prefix, file }) {
  const filename = buildFilename(prefix, file.mimetype);

  if (useBlobStorage) {
    const blob = await put(`${folder}/${filename}`, file.buffer, {
      access: "public",
      contentType: file.mimetype,
      token: config.blob.token,
    });
    return blob.url;
  }

  if (isVercel) {
    throw new Error("Image uploads on Vercel require BLOB_READ_WRITE_TOKEN to be configured");
  }

  mkdirSync(localDir, { recursive: true });
  await writeFile(path.join(localDir, filename), file.buffer);
  return `/uploads/${folder}/${filename}`;
}

async function deleteImage(url, localDir) {
  if (!url) return;

  if (/^https?:\/\//i.test(url)) {
    if (useBlobStorage) {
      try {
        await del(url, { token: config.blob.token });
      } catch {
        // Best-effort cleanup — an already-deleted blob is not an error.
      }
    }
    return;
  }

  if (isVercel) return;

  const filename = path.basename(url);
  const full = path.join(localDir, filename);
  if (existsSync(full)) {
    try {
      unlinkSync(full);
    } catch {
      // Best-effort cleanup — not worth failing the request over.
    }
  }
}

/** Saves an uploaded user avatar (Vercel Blob when configured, local disk otherwise). */
export const saveAvatarUpload = (userId, file) =>
  saveImage({ folder: "avatars", localDir: AVATARS_DIR, prefix: String(userId), file });

/** Best-effort cleanup for both Vercel Blob URLs and legacy local /uploads paths. */
export const deleteAvatarFile = (avatarUrl) => deleteImage(avatarUrl, AVATARS_DIR);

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

/* ── Today's Offer banners ─────────────────────────────────────────────────── */

/** Saves an uploaded Today's Offer banner (Vercel Blob when configured, local disk otherwise). */
export const saveTodaysOfferUpload = (offerId, file) =>
  saveImage({ folder: "todays-offer", localDir: TODAYS_OFFER_DIR, prefix: String(offerId), file });

/** Best-effort cleanup for both Vercel Blob URLs and legacy local /uploads paths. */
export const deleteTodaysOfferImage = (imageUrl) => deleteImage(imageUrl, TODAYS_OFFER_DIR);

/** Same error-shape wrapper as handleAvatarUpload, for the same reason. */
export function handleTodaysOfferUpload(req, res, next) {
  bannerUpload(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        error: "Image is too large",
        fields: { image: "Choose an image under 4MB" },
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
