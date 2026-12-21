import { waitUntil } from "@vercel/functions";
import { config, isVercel } from "../config.js";
import { query } from "../db.js";
import { mailEnabled, transporter, mailFrom } from "../mailer.js";
import { loadTicket } from "./load.js";
import { renderTicketPdf, ticketFilename } from "./pdf.js";

/**
 * E-ticket emails: composing them, and sending them without ever putting a
 * booking at risk.
 *
 * The rule everything here follows: a booking is paid and committed before
 * any email is attempted, and nothing about email can fail or delay it. The
 * booking routes call `startTicketEmail` after COMMIT; it answers immediately
 * with where the ticket is going (so the confirmation page can say so) and
 * sends in the background. Outcomes are written to the booking row
 * (ticket_emailed_at / ticket_email_error) instead of being thrown.
 */

/* ── Copy ─────────────────────────────────────────────────────────────── */

const COPY = {
  en: {
    subject: (t) => `Your Navora e-ticket ${t.ref} — ${t.fromCode} → ${t.toCode}, ${t.date}`,
    heading: "Your booking is confirmed",
    intro: (name) => `Hi ${name}, your ticket is attached as a PDF. Show it — or just the ticket number — when you board.`,
    ticketNo: "Ticket no.", totalPaid: "Total paid", passenger: "Passenger",
    arrive: "Arrive at least 20 minutes before departure.",
    policy: (h) => `You can cancel up to ${h} hours before departure for a partial refund, from My Trips.`,
    nonRefundable: "This ticket is non-refundable.",
    cancelled: "This booking has been cancelled and is not valid for travel.",
    button: "View my trips",
    footer: "You're receiving this because you booked on Navora. You can turn ticket emails off under Profile → Preferences → Email Updates.",
    labels: {},
    modeLabel: null,   // English uses load.js's own ("Bus Ticket")
    money: (n) => `৳${n.toLocaleString("en-US")}`,
  },
  bn: {
    subject: (t) => `আপনার Navora ই-টিকেট ${t.ref} — ${t.fromCode} → ${t.toCode}, ${t.date}`,
    heading: "আপনার বুকিং নিশ্চিত হয়েছে",
    intro: (name) => `প্রিয় ${name}, আপনার টিকেটটি PDF হিসেবে সংযুক্ত করা হয়েছে। যাত্রায় ওঠার সময় এটি — অথবা শুধু টিকেট নম্বর — দেখান।`,
    ticketNo: "টিকেট নং", totalPaid: "মোট পরিশোধ", passenger: "যাত্রী",
    arrive: "যাত্রার অন্তত ২০ মিনিট আগে পৌঁছান।",
    policy: (h) => `যাত্রার ${Number(h).toLocaleString("bn-BD")} ঘণ্টা আগ পর্যন্ত 'আমার যাত্রা' থেকে বাতিল করলে আংশিক ফেরত পাবেন।`,
    nonRefundable: "এই টিকেটটি অফেরতযোগ্য।",
    cancelled: "এই বুকিংটি বাতিল করা হয়েছে এবং যাত্রার জন্য বৈধ নয়।",
    button: "আমার যাত্রা দেখুন",
    footer: "আপনি Navora-তে বুকিং করেছেন বলে এই ইমেইল পাচ্ছেন। প্রোফাইল → পছন্দসমূহ → ইমেইল আপডেট থেকে টিকেট ইমেইল বন্ধ করতে পারেন।",
    // Detail labels come from load.js in English, keyed for exactly this lookup.
    labels: {
      Operator: "অপারেটর", Flight: "ফ্লাইট", "Train No.": "ট্রেন নং", Date: "তারিখ", Class: "শ্রেণী",
      Seats: "আসন", Selection: "নির্বাচন", Boarding: "ওঠার স্থান", Dropping: "নামার স্থান", Payment: "পেমেন্ট",
    },
    modeLabel: { bus: "বাস টিকেট", train: "ট্রেন টিকেট", air: "ফ্লাইট টিকেট", launch: "লঞ্চ টিকেট" },
    money: (n) => `৳${n.toLocaleString("bn-BD")}`,
  },
};

/** Everything a traveller typed — names, boarding points — goes through this
 *  before reaching the HTML, so a name like `<img src=x>` stays text. */
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function composeTicketEmail(t) {
  const c = COPY[t.language] ?? COPY.en;
  const cancelled = t.status === "cancelled" || t.status === "refunded";
  const tripsUrl = `${config.clientOrigin}/dashboard/upcoming`;
  const rows = [[c.passenger, t.passenger], ...t.details.map(([k, v]) => [c.labels[k] ?? k, v])];
  const firstName = String(t.passenger).split(/[ ,]/)[0] || t.passenger;

  const notice = cancelled ? c.cancelled
    : `${c.arrive} ${t.refundable ? c.policy(t.policyHours) : c.nonRefundable}`;

  /* Email clients ignore <style> blocks and most modern CSS, so this is a
     600px table with every style inline — the one layout that renders the
     same in Gmail, Outlook and phone mail apps. */
  const html = `<!doctype html>
<html lang="${t.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.subject(t))}</title></head>
<body style="margin:0;padding:0;background:#F4F7FC;font-family:'Segoe UI',Roboto,'Noto Sans Bengali',Arial,sans-serif;color:#12244A;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7FC;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E1E5ED;border-radius:16px;overflow:hidden;">

  <tr><td style="background:#12244A;background-image:linear-gradient(135deg,#12244A 0%,#0E3D26 100%);padding:24px 28px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:0.5px;">N<span style="color:#27C96F;">a</span>vor<span style="color:#27C96F;">a</span>
        <div style="font-size:11px;font-weight:600;color:#9FB0CC;letter-spacing:1.5px;text-transform:uppercase;margin-top:4px;">${esc(c.modeLabel?.[t.mode] ?? t.modeLabel)}</div></td>
      <td align="right" style="color:#9FB0CC;font-size:11px;">${esc(c.ticketNo)}
        <div style="font-family:'Courier New',monospace;font-size:17px;font-weight:700;color:#ffffff;margin-top:4px;">${esc(t.ref)}</div></td>
    </tr></table>
  </td></tr>

  <tr><td style="padding:26px 28px 6px;">
    <div style="font-size:20px;font-weight:800;">${esc(c.heading)}</div>
    <div style="font-size:14px;line-height:1.6;color:#55627A;margin-top:6px;">${esc(c.intro(firstName))}</div>
  </td></tr>

  <tr><td style="padding:18px 28px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7FC;border-radius:12px;">
      <tr>
        <td style="padding:18px 20px;" width="40%">
          <div style="font-size:26px;font-weight:800;">${esc(t.fromCode)}</div>
          <div style="font-size:12px;color:#6E788C;">${esc(t.fromName)}</div>
          <div style="font-size:15px;font-weight:700;margin-top:8px;">${esc(t.dep)}</div>
        </td>
        <td align="center" style="font-size:12px;color:#6E788C;" width="20%">${esc(t.dur)}<div style="color:#1FA65C;font-size:18px;line-height:1;">&rarr;</div>${esc(t.date)}</td>
        <td align="right" style="padding:18px 20px;" width="40%">
          <div style="font-size:26px;font-weight:800;">${esc(t.toCode)}</div>
          <div style="font-size:12px;color:#6E788C;">${esc(t.toName)}</div>
          <div style="font-size:15px;font-weight:700;margin-top:8px;">${esc(t.arr)}</div>
        </td>
      </tr>
    </table>
  </td></tr>

  <tr><td style="padding:4px 28px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${rows.map(([k, v]) => `<tr>
        <td style="padding:9px 0;border-bottom:1px solid #EEF1F6;font-size:12px;color:#6E788C;text-transform:uppercase;letter-spacing:0.6px;" width="38%">${esc(k)}</td>
        <td style="padding:9px 0;border-bottom:1px solid #EEF1F6;font-size:14px;font-weight:600;" align="right">${esc(v)}</td>
      </tr>`).join("")}
      <tr>
        <td style="padding:14px 0 0;font-size:13px;color:#6E788C;">${esc(c.totalPaid)}</td>
        <td style="padding:14px 0 0;font-size:22px;font-weight:800;color:#1FA65C;" align="right">${esc(c.money(t.total))}</td>
      </tr>
    </table>
  </td></tr>

  <tr><td style="padding:18px 28px;">
    <div style="background:${cancelled ? "#FDECEE" : "#EAF7F0"};border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.55;color:${cancelled ? "#B4123C" : "#17744A"};">${esc(notice)}</div>
  </td></tr>

  <tr><td align="center" style="padding:4px 28px 28px;">
    <a href="${esc(tripsUrl)}" style="display:inline-block;background:#12244A;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:10px;">${esc(c.button)}</a>
  </td></tr>

</table>
<div style="max-width:600px;font-size:11px;line-height:1.6;color:#8A94A8;padding:16px 12px 0;">${esc(c.footer)}</div>
</td></tr></table>
</body></html>`;

  /* The plain-text part: what text-only clients and many spam filters read.
     A message that is HTML alone is more likely to land in spam. */
  const text = [
    c.heading, "", c.intro(firstName), "",
    `${c.ticketNo}: ${t.ref}`,
    `${t.fromName} (${t.fromCode}) → ${t.toName} (${t.toCode})`,
    `${t.date} · ${t.dep} → ${t.arr} · ${t.dur}`,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    `${c.totalPaid}: ${c.money(t.total)}`,
    "", notice, "", `${c.button}: ${tripsUrl}`, "", c.footer,
  ].join("\n");

  return { subject: c.subject(t), html, text };
}

/* ── Sending ──────────────────────────────────────────────────────────── */

/** Gmail only sends as the signed-in account, so the display name is added
 *  around the bare address rather than configured separately. */
const fromHeader = () => (mailFrom.includes("<") ? mailFrom : `"Navora" <${mailFrom}>`);

async function deliver(ticket) {
  try {
    const { subject, html, text } = composeTicketEmail(ticket);
    await transporter.sendMail({
      from: fromHeader(),
      to: ticket.recipient,
      subject, html, text,
      attachments: [{ filename: ticketFilename(ticket.ref), content: renderTicketPdf(ticket), contentType: "application/pdf" }],
    });
    await query(
      `UPDATE bookings SET ticket_emailed_at = now(), ticket_email_error = NULL WHERE ref = $1`,
      [ticket.ref]
    );
    console.log(`  ✉ ticket ${ticket.ref} emailed to ${ticket.recipient}`);
    return { status: "sent", to: ticket.recipient };
  } catch (err) {
    const message = String(err?.message ?? err).slice(0, 500);
    await query(`UPDATE bookings SET ticket_email_error = $2 WHERE ref = $1`, [ticket.ref, message]).catch(() => {});
    console.error(`  ✗ ticket ${ticket.ref} email to ${ticket.recipient} failed: ${message}`);
    return { status: "failed", to: ticket.recipient, error: message };
  }
}

/**
 * Called by every booking route right after COMMIT. Resolves quickly with what
 * will happen — `sending` (and to whom), `opted_out`, or `disabled` — and does
 * the actual sending in the background. Never throws: by the time this runs
 * the traveller has paid, and nothing here may turn that into an error.
 */
export async function startTicketEmail(ref) {
  try {
    if (!mailEnabled) return { status: "disabled" };
    const ticket = await loadTicket(ref);
    if (!ticket) return { status: "disabled" };
    if (!ticket.notifyEmail) return { status: "opted_out", to: ticket.recipient };
    const delivery = deliver(ticket);   // deliberately not awaited — deliver() records its own outcome
    if (isVercel) waitUntil(delivery);
    return { status: "sending", to: ticket.recipient };
  } catch (err) {
    console.error(`  ✗ ticket ${ref}: couldn't start email — ${err.message}`);
    return { status: "failed" };
  }
}

/**
 * An explicit "email me my ticket" from the dashboard. Sent even when the
 * Email Updates toggle is off — that toggle stops automatic emails, and this
 * is the traveller asking for one — and awaited, so the button can report
 * whether it actually went.
 */
export async function resendTicketEmail(ticket) {
  if (!mailEnabled) return { status: "disabled" };
  return deliver(ticket);
}
