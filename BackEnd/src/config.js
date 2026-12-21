import "dotenv/config";

export const isVercel = Boolean(process.env.VERCEL);

function required(name) {
  const v = process.env[name];
  if (!v) {
    if (isVercel) {
      throw new Error(`[config] Missing required environment variable: ${name}`);
    }
    console.error(`\n[config] Missing required env var: ${name}`);
    console.error("[config] Copy BackEnd/.env.example to BackEnd/.env and fill it in.\n");
    process.exit(1);
  }
  return v;
}

function parseAllowedOrigins(raw) {
  const list = String(raw ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter((s) => s.length > 0 && s !== "*");
  if (list.length > 0) return list;
  return isVercel ? [] : ["http://localhost:5173"];
}

const rawOrigins = process.env.FRONTEND_URL ?? process.env.CLIENT_ORIGIN ?? (isVercel ? "" : "http://localhost:5173");
const allowedOrigins = parseAllowedOrigins(rawOrigins);
const databaseUrl = (process.env.DATABASE_URL ?? "").trim();

export const config = {
  port: Number(process.env.PORT ?? 4000),
  allowedOrigins,
  /** Primary frontend origin (first entry in FRONTEND_URL / CLIENT_ORIGIN), used for email links. */
  clientOrigin: allowedOrigins[0] ?? "http://localhost:5173",

  db: databaseUrl
    ? {
        connectionString: databaseUrl,
      }
    : {
        connectionString: "",
        host: process.env.DB_HOST ?? "localhost",
        port: Number(process.env.DB_PORT ?? 5432),
        name: process.env.DB_NAME ?? "navora",
        user: required("DB_USER"),
        password: required("DB_PASSWORD"),
      },

  jwt: {
    secret: required("JWT_SECRET"),
    expiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  },

  blob: {
    token: (process.env.BLOB_READ_WRITE_TOKEN ?? "").trim(),
  },

  /* Outgoing email (e-tickets). Deliberately NOT required: without it the API
     still runs and bookings still work, tickets just aren't emailed. That keeps
     a fresh checkout usable before anyone has set up a mailbox. With Gmail,
     SMTP_PASS is a 16-character App Password, never the account password. */
  mail: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 465),
    user: process.env.SMTP_USER ?? "",
    pass: (process.env.SMTP_PASS ?? "").replace(/\s+/g, ""),   // Google shows it as "abcd efgh ijkl mnop"
    from: process.env.MAIL_FROM || process.env.SMTP_USER || "",
  },

  /* Social sign-in through Firebase. Only the project ID is needed: checking
     a Firebase sign-in token uses Google's public keys, so no private service
     account key has to live on this server. Optional like mail — without it
     the Google button simply reports that it isn't set up. */
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID ?? "",
  },
};
