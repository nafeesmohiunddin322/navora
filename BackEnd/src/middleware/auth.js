import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { query } from "../db.js";

export function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email, role: user.role },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

/**
 * Rejects the request unless it carries a valid `Authorization: Bearer <jwt>`
 * that was issued *after* the account's password last changed.
 *
 * A JWT can't be revoked on its own, so the timestamp comparison is what makes
 * "change my password" actually end other sessions: every token minted before
 * that moment stops being accepted.
 */
export async function requireAuth(req, res, next) {
  const header = req.get("authorization") ?? "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing bearer token" });
  }

  let claims;
  try {
    claims = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    const expired = err.name === "TokenExpiredError";
    return res.status(401).json({ error: expired ? "Session expired" : "Invalid token" });
  }

  try {
    const { rows } = await query(
      "SELECT role, is_active, extract(epoch from password_changed_at) AS pw_changed FROM users WHERE id = $1",
      [claims.sub]
    );
    const user = rows[0];

    if (!user) return res.status(401).json({ error: "Account no longer exists" });
    if (!user.is_active) return res.status(403).json({ error: "This account has been deactivated" });

    // `iat` is whole seconds, so floor the other side before comparing to avoid
    // a token minted in the same second being rejected by sub-second drift.
    if (claims.iat < Math.floor(Number(user.pw_changed))) {
      return res.status(401).json({ error: "Your password changed — please sign in again" });
    }

    // The role is read from the database, not trusted from the token, so
    // demoting an admin takes effect on their very next request.
    req.auth = { ...claims, role: user.role };
    next();
  } catch (err) {
    next(err);
  }
}

/** requireAuth, plus the account must currently hold the admin role. */
export function requireAdmin(req, res, next) {
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (req.auth?.role !== "admin") {
      return res.status(403).json({ error: "Admin access only" });
    }
    next();
  });
}
