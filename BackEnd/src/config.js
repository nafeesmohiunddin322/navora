import "dotenv/config";

function required(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`\n[config] Missing required env var: ${name}`);
    console.error("[config] Copy BackEnd/.env.example to BackEnd/.env and fill it in.\n");
    process.exit(1);
  }
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",

  db: {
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
