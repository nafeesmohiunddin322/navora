import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "../db.js";
import { signToken, requireAuth } from "../middleware/auth.js";
import { pool } from "../db.js";
import { firebaseEnabled, verifyFirebaseToken } from "../firebase.js";

export const authRouter = Router();

const BCRYPT_ROUNDS = 12;

/* ── Validation ─────────────────────────────────────────────────────────── */

const email = z
  .string()
  .trim()
  .min(1, "Email is required")
  .email("Enter a valid email address")
  .max(255)
  .toLowerCase();

const password = z
  .string()
  .min(6, "Password must be at least 6 characters")
  .max(72, "Password must be at most 72 characters"); // bcrypt truncates past 72

const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email,
  password,
  phone: z
    .string()
    .trim()
    .regex(/^01[3-9]\d{8}$/, "Enter a valid Bangladeshi number, e.g. 01712345678")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

/** Turns a zod error into the { field: message } shape AuthPage already renders. */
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
  // False for someone who joined through Google and never set a password —
  // the profile page offers "Set a password" instead of "Change password".
  hasPassword: row.has_password,
});

/* ── POST /api/auth/signup ──────────────────────────────────────────────── */

authRouter.post("/signup", async (req, res, next) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", fields: fieldErrors(parsed.error) });
  }
  const { fullName, email, password, phone } = parsed.data;

  try {
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const { rows } = await query(
      `INSERT INTO users (full_name, email, password_hash, phone)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, phone, role, avatar_url, created_at, TRUE AS has_password`,
      [fullName, email, hash, phone ?? null]
    );

    const user = rows[0];
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    if (err.code === "23505") {
      // unique_violation — the email is already registered.
      return res
        .status(409)
        .json({ error: "Account already exists", fields: { email: "This email is already registered" } });
    }
    next(err);
  }
});

/* ── POST /api/auth/login ───────────────────────────────────────────────── */

authRouter.post("/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", fields: fieldErrors(parsed.error) });
  }
  const { email, password } = parsed.data;

  try {
    const { rows } = await query(
      `SELECT id, full_name, email, password_hash, phone, role, is_active, avatar_url, created_at,
              password_hash IS NOT NULL AS has_password
         FROM users
        WHERE email = $1`,
      [email]
    );
    const user = rows[0];

    // Hash even when the user is missing — or has no password — so every
    // failure takes the same time and can't be told apart by timing.
    const hash = user?.password_hash ?? "$2a$12$pK9TS0zajUKx4yUdlxCvQes71BUjL4/9CGnQksN1y9Dba80AG4w6a";
    const ok = (await bcrypt.compare(password, hash)) && Boolean(user?.password_hash);

    // Joined through Google and never set a password: point them at the right
    // button rather than calling their password wrong. Sign-up already reveals
    // whether an email is registered, so this gives nothing new away.
    if (user && !user.password_hash) {
      const { rows: ids } = await query(
        "SELECT provider FROM user_identities WHERE user_id = $1 ORDER BY created_at", [user.id]
      );
      const providers = ids.map((r) => r.provider);
      return res.status(401).json({
        error: `This account signs in with ${signInMethods(false, providers)}. Use that button below.`,
        provider: providers[0] ?? null,
      });
    }

    if (!user || !ok) {
      return res.status(401).json({ error: "Incorrect email or password" });
    }
    if (!user.is_active) {
      return res.status(403).json({ error: "This account has been deactivated" });
    }
    // Staff sign in through the admin portal. Saying so here is safe: the
    // caller has already proved they know this account's password.
    if (user.role === "admin") {
      return res.status(403).json({ error: "This is a staff account — sign in through Staff Login" });
    }

    await query("UPDATE users SET last_login_at = now() WHERE id = $1", [user.id]);

    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

/* ── POST /api/auth/firebase ────────────────────────────────────────────── */

/* Firebase provider ids → the names user_identities stores, and how to name
   them to a traveller. */
const PROVIDERS = { "google.com": "google", "facebook.com": "facebook" };
const PROVIDER_LABEL = { google: "Google", facebook: "Facebook" };

/** "Google", "Facebook", "your password" — joined for a sentence. */
function signInMethods(hasPassword, providers) {
  const parts = [...providers.map((p) => PROVIDER_LABEL[p] ?? p), ...(hasPassword ? ["your password"] : [])];
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} or ${parts.at(-1)}`;
}

/**
 * Signs a traveller in with the token Firebase gave the browser after the
 * Google popup, and answers exactly like /login: Navora's own JWT plus the
 * user. The account is found, linked or created, in that order:
 *
 *   1. This Google account is already linked       → that traveller.
 *   2. A Navora account has the same email         → link it, then sign in.
 *   3. Neither                                     → a new account, no password.
 *
 * Step 2 is only safe because the email comes from the verified token — never
 * from the request body — and the provider vouches that the address is
 * verified. Google does. Firebase never marks a Facebook email as verified,
 * so a Facebook sign-in may create a NEW account but never takes over an
 * existing one by email: otherwise anyone who could put someone else's
 * address on a Facebook account would walk into their Navora account.
 */
authRouter.post("/firebase", async (req, res, next) => {
  if (!firebaseEnabled) {
    return res.status(503).json({ error: "Social sign-in isn't set up on this server yet." });
  }
  const idToken = typeof req.body?.idToken === "string" ? req.body.idToken : "";
  if (!idToken) return res.status(400).json({ error: "Missing sign-in token" });

  let decoded;
  try {
    decoded = await verifyFirebaseToken(idToken);
  } catch {
    return res.status(401).json({ error: "Couldn't verify your sign-in. Please try again." });
  }

  const signInProvider = decoded.firebase?.sign_in_provider;
  const provider = PROVIDERS[signInProvider];
  if (!provider) return res.status(400).json({ error: "This sign-in method isn't supported" });
  const label = PROVIDER_LABEL[provider];

  // The provider's own id for the person, which survives them changing their email.
  const providerUid = decoded.firebase?.identities?.[signInProvider]?.[0] ?? decoded.uid;
  const email = decoded.email?.trim().toLowerCase();
  const emailVerified = decoded.email_verified === true;

  // Navora identifies travellers by email, and some Facebook accounts are
  // registered with only a phone number.
  if (!email) {
    return res.status(400).json({
      error: `Your ${label} account doesn't share an email address, which Navora needs. Sign up with your email instead.`,
    });
  }
  // Google only issues verified addresses; one that isn't is refused outright.
  if (provider === "google" && !emailVerified) {
    return res.status(400).json({ error: "Your Google account's email isn't verified, so it can't be used to sign in." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const USER_COLS = `u.*, u.password_hash IS NOT NULL AS has_password`;
    let { rows } = await client.query(
      `SELECT ${USER_COLS} FROM user_identities i JOIN users u ON u.id = i.user_id
        WHERE i.provider = $1 AND i.provider_uid = $2`,
      [provider, providerUid]
    );
    let user = rows[0];
    const alreadyLinked = Boolean(user);

    if (!user) {
      ({ rows } = await client.query(`SELECT ${USER_COLS} FROM users u WHERE u.email = $1 FOR UPDATE`, [email]));
      user = rows[0];

      // An existing account may only be linked on a provider-verified email.
      // Otherwise say which way that account signs in, so the traveller can
      // use it — without linking anything.
      if (user && !emailVerified) {
        const { rows: ids } = await client.query(
          "SELECT provider FROM user_identities WHERE user_id = $1 ORDER BY created_at", [user.id]
        );
        await client.query("ROLLBACK");
        return res.status(409).json({
          error: `This email already has a Navora account. Sign in with ${signInMethods(user.has_password, ids.map((r) => r.provider))}.`,
        });
      }
    }

    // The same gates as the password login, checked before anything is linked.
    if (user && !user.is_active) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "This account has been deactivated" });
    }
    if (user?.role === "admin") {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "This is a staff account — sign in through Staff Login" });
    }

    let created = false;
    if (!user) {
      const fullName = (decoded.name?.trim() || email.split("@")[0]).slice(0, 120);
      ({ rows } = await client.query(
        `INSERT INTO users (full_name, email, password_hash) VALUES ($1, $2, NULL)
         RETURNING *, FALSE AS has_password`,
        [fullName, email]
      ));
      user = rows[0];
      created = true;
    }

    if (alreadyLinked) {
      await client.query(
        `UPDATE user_identities SET last_used_at = now() WHERE provider = $1 AND provider_uid = $2`,
        [provider, providerUid]
      );
    } else {
      await client.query(
        `INSERT INTO user_identities (user_id, provider, provider_uid, email) VALUES ($1, $2, $3, $4)`,
        [user.id, provider, providerUid, email]
      );
    }
    await client.query("UPDATE users SET last_login_at = now() WHERE id = $1", [user.id]);
    await client.query("COMMIT");

    res.status(created ? 201 : 200).json({ token: signToken(user), user: publicUser(user), created });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    // Two first-time sign-ins for the same person racing each other: one wins
    // the unique email or identity, the other can simply try again.
    if (err.code === "23505") return res.status(409).json({ error: "Please try signing in again." });
    next(err);
  } finally {
    client.release();
  }
});

/* ── GET /api/auth/me ───────────────────────────────────────────────────── */

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, full_name, email, phone, role, avatar_url, created_at,
              password_hash IS NOT NULL AS has_password
         FROM users
        WHERE id = $1 AND is_active`,
      [req.auth.sub]
    );
    if (!rows[0]) return res.status(404).json({ error: "User no longer exists" });
    res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    next(err);
  }
});
