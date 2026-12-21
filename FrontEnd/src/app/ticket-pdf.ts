import { jsPDF } from "jspdf";

export interface TicketPdfData {
  ticketId: string;
  modeLabel: string; // "Bus Ticket" / "Train Ticket" / "Launch Ticket"
  fromCode: string;
  toCode: string;
  fromName: string;
  toName: string;
  dep?: string;
  arr?: string;
  dur?: string;
  detailRows: [string, string][];
  passengerName: string;
  passengerPhone: string;
  passengerEmail?: string;
  total: number;
}

const NAVY: [number, number, number] = [18, 36, 74];
const GREEN: [number, number, number] = [31, 166, 92];
const DARK_GREEN: [number, number, number] = [14, 61, 38];
const MUTED: [number, number, number] = [110, 120, 140];
const BORDER: [number, number, number] = [225, 229, 237];
const LIGHT_BG: [number, number, number] = [244, 247, 252];

export const downloadTicketPdf = (data: TicketPdfData) => {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  const cardW = pageW - margin * 2;

  // ---- Header band ----
  const headerH = 92;
  const grad = (x: number, y: number, w: number, h: number, from: [number,number,number], to: [number,number,number]) => {
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const r = from[0] + (to[0]-from[0])*t;
      const g = from[1] + (to[1]-from[1])*t;
      const b = from[2] + (to[2]-from[2])*t;
      doc.setFillColor(r, g, b);
      doc.rect(x + (w*i)/steps, y, w/steps + 0.5, h, "F");
    }
  };
  grad(margin, margin, cardW, headerH, NAVY, DARK_GREEN);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("NAVORA", margin + 24, margin + 36);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(220, 228, 240);
  doc.text(data.modeLabel.toUpperCase(), margin + 24, margin + 52);

  doc.setTextColor(200, 210, 225);
  doc.setFontSize(8);
  doc.text("TICKET NO.", pageW - margin - 24, margin + 30, { align: "right" });
  doc.setTextColor(255, 255, 255);
  doc.setFont("courier", "bold");
  doc.setFontSize(14);
  doc.text(data.ticketId, pageW - margin - 24, margin + 48, { align: "right" });

  // ---- Route strip ----
  let y = margin + headerH + 40;
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.text(data.fromCode, margin + 24, y);
  doc.text(data.toCode, pageW - margin - 24, y, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(data.fromName, margin + 24, y + 14);
  doc.text(data.toName, pageW - margin - 24, y + 14, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text(data.dep ?? "—", margin + 24, y + 30);
  doc.text(data.arr ?? "—", pageW - margin - 24, y + 30, { align: "right" });

  // dashed connecting line with duration
  const lineY = y + 8;
  const lx1 = margin + 100, lx2 = pageW - margin - 100;
  doc.setDrawColor(...BORDER);
  doc.setLineDashPattern([3, 3], 0);
  doc.line(lx1, lineY, lx2, lineY);
  doc.setLineDashPattern([], 0);
  if (data.dur) {
    doc.setFillColor(255, 255, 255);
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "normal");
    const midX = (lx1 + lx2) / 2;
    doc.rect(midX - 20, lineY - 7, 40, 12, "F");
    doc.text(data.dur, midX, lineY + 1.5, { align: "center" });
  }

  y += 46;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.75);
  doc.line(margin + 24, y, pageW - margin - 24, y);

  // ---- Passenger + detail grid ----
  y += 24;
  const colGap = 20;
  const colW = (cardW - 48 - colGap * 2) / 3;
  const allRows: [string, string][] = [["Passenger", data.passengerName || "—"], ...data.detailRows];

  let col = 0;
  let rowStartY = y;
  const rowH = 34;
  allRows.forEach((row, i) => {
    const cx = margin + 24 + col * (colW + colGap);
    const cy = rowStartY + Math.floor(i / 3) * rowH;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(row[0].toUpperCase(), cx, cy);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    const val = doc.splitTextToSize(row[1] || "—", colW);
    doc.text(val, cx, cy + 14);
    col = (col + 1) % 3;
  });

  const gridRows = Math.ceil(allRows.length / 3);
  y = rowStartY + gridRows * rowH + 10;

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
  const contact = [data.passengerPhone, data.passengerEmail].filter(Boolean).join("   •   ");
  doc.text(contact || "—", margin + 24, y + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("TOTAL PAID", pageW - margin - 24, y - 2, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...NAVY);
  doc.text(`Tk ${data.total.toLocaleString()}`, pageW - margin - 24, y + 16, { align: "right" });

  y += 34;

  // ---- Footer notice ----
  const footH = 44;
  doc.setFillColor(...LIGHT_BG);
  doc.roundedRect(margin + 24, y, cardW - 48, footH, 6, 6, "F");
  // Draw a small checkmark glyph manually — jsPDF's built-in Helvetica only
  // covers WinAnsi, so a literal ✓ character renders as mojibake.
  doc.setDrawColor(...GREEN);
  doc.setLineWidth(1.4);
  doc.setLineCap("round");
  doc.setLineJoin("round");
  doc.line(margin + 40, y + 14, margin + 43, y + 17);
  doc.line(margin + 43, y + 17, margin + 49, y + 10);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...GREEN);
  doc.text("VALID TICKET", margin + 55, y + 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  const notice = doc.splitTextToSize(
    "Show this ticket (with QR/ticket number) at boarding. Arrive at least 20 minutes before departure. Free cancellation up to 6 hours prior; a fee applies after that.",
    cardW - 76
  );
  doc.text(notice, margin + 38, y + 32);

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
    `Generated by Navora on ${new Date().toLocaleString("en-GB", { day:"numeric", month:"short", year:"numeric", hour:"numeric", minute:"2-digit" })}`,
    pageW / 2, cardBottom + 24, { align: "center" }
  );

  doc.save(`Navora-Ticket-${data.ticketId}.pdf`);
};
