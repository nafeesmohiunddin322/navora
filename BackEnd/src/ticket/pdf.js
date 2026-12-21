import { jsPDF } from "jspdf";

/**
 * The printable e-ticket, rendered on the server.
 *
 * Ported from the frontend's ticket-pdf.ts so the design is unchanged, but it
 * now lives here because the ticket email needs it as an attachment — and
 * once the server can make it, the site's Download buttons fetch this same
 * file instead of drawing a second copy that could drift out of step.
 *
 * jsPDF's built-in Helvetica covers only the Windows-1252 character set, which
 * is why amounts read "Tk" rather than "৳" and the check mark is drawn as
 * lines. It also means Bangla text can't be drawn without embedding a Bengali
 * font; anything outside that set is dropped by `safe()` rather than printed
 * as garbage. The HTML email, which has no such limit, carries the Bangla.
 */

const NAVY = [18, 36, 74];
const GREEN = [31, 166, 92];
const DARK_GREEN = [14, 61, 38];
const MUTED = [110, 120, 140];
const BORDER = [225, 229, 237];
const LIGHT_BG = [244, 247, 252];

/* Latin-1 plus the Windows-1252 extras the ticket actually uses (· — × …). */
const safe = (s) =>
  String(s ?? "").replace(/[^ -~ -ÿ–—…•]/g, "").replace(/\s{2,}/g, " ").trim() || "—";

export function renderTicketPdf(t) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  const cardW = pageW - margin * 2;

  // ---- Header band (a stepped gradient — jsPDF has no gradient fill) ----
  const headerH = 92;
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1);
    doc.setFillColor(...NAVY.map((c, j) => c + (DARK_GREEN[j] - c) * k));
    doc.rect(margin + (cardW * i) / steps, margin, cardW / steps + 0.5, headerH, "F");
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("NAVORA", margin + 24, margin + 36);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(220, 228, 240);
  doc.text(t.modeLabel.toUpperCase(), margin + 24, margin + 52);

  doc.setTextColor(200, 210, 225);
  doc.setFontSize(8);
  doc.text("TICKET NO.", pageW - margin - 24, margin + 30, { align: "right" });
  doc.setTextColor(255, 255, 255);
  doc.setFont("courier", "bold");
  doc.setFontSize(14);
  doc.text(t.ref, pageW - margin - 24, margin + 48, { align: "right" });

  // ---- Route strip ----
  let y = margin + headerH + 40;
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.text(safe(t.fromCode), margin + 24, y);
  doc.text(safe(t.toCode), pageW - margin - 24, y, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(safe(t.fromName), margin + 24, y + 14);
  doc.text(safe(t.toName), pageW - margin - 24, y + 14, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text(safe(t.dep), margin + 24, y + 30);
  doc.text(safe(t.arr), pageW - margin - 24, y + 30, { align: "right" });

  // Dashed connecting line with the duration sitting on it
  const lineY = y + 8;
  const lx1 = margin + 100, lx2 = pageW - margin - 100;
  doc.setDrawColor(...BORDER);
  doc.setLineDashPattern([3, 3], 0);
  doc.line(lx1, lineY, lx2, lineY);
  doc.setLineDashPattern([], 0);
  if (t.dur) {
    const midX = (lx1 + lx2) / 2;
    doc.setFillColor(255, 255, 255);
    doc.rect(midX - 22, lineY - 7, 44, 12, "F");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "normal");
    doc.text(t.dur, midX, lineY + 1.5, { align: "center" });
  }

  y += 46;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.75);
  doc.line(margin + 24, y, pageW - margin - 24, y);

  // ---- Passenger + detail grid, three columns ----
  y += 24;
  const colGap = 20;
  const colW = (cardW - 48 - colGap * 2) / 3;
  const rows = [["Passenger", t.passenger], ...t.details];
  const rowH = 34;
  rows.forEach(([label, value], i) => {
    const cx = margin + 24 + (i % 3) * (colW + colGap);
    const cy = y + Math.floor(i / 3) * rowH;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), cx, cy);
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    // One line per cell: a long seat list is shortened rather than spilling
    // into the row below.
    const [first, ...rest] = doc.splitTextToSize(safe(value), colW);
    doc.text(rest.length ? `${first.replace(/.{0,2}$/, "")}…` : first, cx, cy + 14);
  });
  y += Math.ceil(rows.length / 3) * rowH + 10;

  doc.setDrawColor(...BORDER);
  doc.line(margin + 24, y, pageW - margin - 24, y);

  // ---- Contact + total ----
  y += 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text("CONTACT", margin + 24, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(safe([t.contactPhone, t.recipient].filter(Boolean).join("   •   ")), margin + 24, y + 14);

  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("TOTAL PAID", pageW - margin - 24, y - 2, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...NAVY);
  doc.text(`Tk ${t.total.toLocaleString("en-US")}`, pageW - margin - 24, y + 16, { align: "right" });

  y += 34;

  // ---- Footer notice ----
  const footH = 44;
  const cancelled = t.status === "cancelled" || t.status === "refunded";
  doc.setFillColor(...(cancelled ? [253, 236, 238] : LIGHT_BG));
  doc.roundedRect(margin + 24, y, cardW - 48, footH, 6, 6, "F");
  if (!cancelled) {
    // Check mark drawn as two strokes — Helvetica has no ✓ glyph.
    doc.setDrawColor(...GREEN);
    doc.setLineWidth(1.4);
    doc.setLineCap("round");
    doc.setLineJoin("round");
    doc.line(margin + 40, y + 14, margin + 43, y + 17);
    doc.line(margin + 43, y + 17, margin + 49, y + 10);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...(cancelled ? [190, 18, 60] : GREEN));
  doc.text(cancelled ? "CANCELLED - NOT VALID FOR TRAVEL" : "VALID TICKET", margin + (cancelled ? 38 : 55), y + 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  // The cancellation window comes from the booking itself — it differs by
  // mode (bus 6h, train and air 4h) — rather than the fixed "6 hours" the
  // browser version printed on every ticket.
  const policy = t.refundable
    ? `Cancel up to ${t.policyHours} hours before departure for a partial refund.`
    : "This ticket is non-refundable.";
  doc.text(
    doc.splitTextToSize(`Show this ticket (with its ticket number) at boarding. Arrive at least 20 minutes before departure. ${policy}`, cardW - 76),
    margin + 38, y + 32
  );

  // ---- Outer card border ----
  const cardBottom = y + footH + 24;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(1);
  doc.roundedRect(margin, margin, cardW, cardBottom - margin, 10, 10, "S");

  // ---- Page footer ----
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(
    `Generated by Navora on ${new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" })}`,
    pageW / 2, cardBottom + 24, { align: "center" }
  );

  return Buffer.from(doc.output("arraybuffer"));
}

export const ticketFilename = (ref) => `Navora-Ticket-${ref}.pdf`;
