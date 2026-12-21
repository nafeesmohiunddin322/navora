import nodemailer from "nodemailer";
import { config } from "./config.js";

/**
 * The one SMTP connection the API sends mail through.
 *
 * Nodemailer is transport-agnostic: Gmail today, a transactional provider
 * (Brevo, Resend, SES…) later, by changing the SMTP_* values in .env and
 * nothing here. When those values are missing, `mailEnabled` is false and
 * callers skip sending rather than fail — see config.js for why mail is
 * optional.
 */
const { host, port, user, pass, from } = config.mail;

export const mailEnabled = Boolean(host && user && pass && from);

export const transporter = mailEnabled
  ? nodemailer.createTransport({
      host, port,
      // Port 465 speaks TLS from the first byte; 587 starts plain and upgrades.
      secure: port === 465,
      auth: { user, pass },
    })
  : null;

export const mailFrom = from;

/**
 * Checks the credentials once at startup, so a wrong App Password shows up in
 * the terminal the moment the server starts — not as a mystery the first time
 * someone buys a ticket.
 */
export async function verifyMailer() {
  if (!mailEnabled) {
    console.log("  • email: disabled (set SMTP_HOST, SMTP_USER, SMTP_PASS in .env to send e-tickets)");
    return;
  }
  try {
    await transporter.verify();
    console.log(`  ✓ email: sending as ${from}`);
  } catch (err) {
    console.error(`  ✗ email: SMTP login failed — ${err.message}`);
    console.error("    Bookings still work; tickets won't be emailed until this is fixed.");
  }
}
