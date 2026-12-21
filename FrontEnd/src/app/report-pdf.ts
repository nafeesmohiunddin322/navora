import { jsPDF } from "jspdf";
import type { AdminReport } from "@/app/api";

/**
 * The admin Reports page's "Export PDF".
 *
 * Built from the report the page has already loaded rather than fetched again,
 * so the file always matches what is on screen — same period, same numbers.
 *
 * jsPDF's built-in Helvetica covers only Windows-1252, so amounts read "Tk"
 * instead of "৳" and route names are passed through `safe()`, which drops any
 * character outside that set rather than printing garbage.
 */

type RGB = [number, number, number];
const NAVY: RGB = [18, 36, 74];
const DARK_GREEN: RGB = [14, 61, 38];
const GREEN: RGB = [21, 128, 61];
const RED: RGB = [185, 28, 28];
const MUTED: RGB = [107, 122, 153];
const BORDER: RGB = [225, 229, 237];
const LIGHT_BG: RGB = [244, 247, 252];

const MODES = ["bus", "train", "air", "launch"] as const;
const MODE_LABEL = { bus: "Bus", train: "Train", air: "Flight", launch: "Launch" } as const;
const PERIOD_LABEL: Record<AdminReport["period"], string> = {
  "7d": "Last 7 Days", "30d": "Last 30 Days", "90d": "Last 90 Days", year: "This Year",
};
const PERIOD_DAYS: Record<AdminReport["period"], number> = { "7d": 7, "30d": 30, "90d": 90, year: 365 };

const safe = (s: string) => s.replace(/[^ -~ -ÿ]/g, "").replace(/\s{2,}/g, " ").trim() || "-";
const tk = (n: number) => `Tk ${Math.round(n).toLocaleString("en-US")}`;
// Built by hand: en-GB's ICU data renders September as "Sept" but every other
// month as its three-letter form, which would clash with the chart's "22 Sep".
const MONTH_ABBR = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const dateText = (d: Date) => `${d.getDate()} ${MONTH_ABBR[d.getMonth()]} ${d.getFullYear()}`;
const timeText = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** null means the previous period had nothing to compare with. */
const growth = (pct: number | null) =>
  pct === null ? { text: "No prior-period data", color: MUTED }
  : { text: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}% vs prior period`, color: pct >= 0 ? GREEN : RED };

export function downloadReportPdf(report: AdminReport) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 40;
  const W = pageW - M * 2;

  // The window the report covers, worked out the same way the server does:
  // today and the days-1 before it.
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - (PERIOD_DAYS[report.period] - 1));

  const setText = (rgb: RGB) => doc.setTextColor(rgb[0], rgb[1], rgb[2]);
  const rule = (y: number) => { doc.setDrawColor(...BORDER); doc.setLineWidth(0.75); doc.line(M, y, M + W, y); };
  const heading = (text: string, y: number) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); setText(NAVY);
    doc.text(text, M, y);
  };

  /* ── Header band (a stepped gradient — jsPDF has no gradient fill) ── */
  const headerH = 72;
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const k = i / (steps - 1);
    doc.setFillColor(NAVY[0] + (DARK_GREEN[0] - NAVY[0]) * k, NAVY[1] + (DARK_GREEN[1] - NAVY[1]) * k, NAVY[2] + (DARK_GREEN[2] - NAVY[2]) * k);
    doc.rect(M + (W * i) / steps, M, W / steps + 0.5, headerH, "F");
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(20);
  doc.text("NAVORA", M + 22, M + 31);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(220, 228, 240);
  doc.text("REPORTS & ANALYTICS", M + 22, M + 46);
  doc.setFontSize(9); doc.setTextColor(200, 210, 225);
  doc.text("PERIOD", M + W - 22, M + 26, { align: "right" });
  doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(255, 255, 255);
  doc.text(PERIOD_LABEL[report.period], M + W - 22, M + 42, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(200, 210, 225);
  doc.text(`${dateText(start)} - ${dateText(end)}`, M + W - 22, M + 56, { align: "right" });

  /* ── KPI boxes ── */
  let y = M + headerH + 24;
  const gap = 10;
  const boxW = (W - gap * 3) / 4;
  const kpis = [
    { label: "TOTAL REVENUE", value: tk(report.totalRevenue), g: growth(report.revenueGrowthPct) },
    { label: "TOTAL BOOKINGS", value: report.totalBookings.toLocaleString("en-US"), g: growth(report.bookingsGrowthPct) },
    { label: "AVG BOOKING VALUE", value: tk(report.avgBookingValue), g: growth(report.avgValueGrowthPct) },
    // With no bookings there is no leading mode; the server still names one (the
    // first in its list), which would read as a real result.
    report.totalBookings === 0
      ? { label: "LEADING MODE", value: "-", g: { text: "No bookings yet", color: MUTED } }
      : { label: "LEADING MODE", value: MODE_LABEL[report.leadingMode.mode], g: { text: `${report.leadingMode.pct}% of all bookings`, color: MUTED } },
  ];
  kpis.forEach((k, i) => {
    const x = M + i * (boxW + gap);
    doc.setFillColor(...LIGHT_BG); doc.roundedRect(x, y, boxW, 62, 6, 6, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(6.8); setText(MUTED);
    doc.text(k.label, x + 10, y + 16);
    doc.setFontSize(14); setText(NAVY);
    doc.text(k.value, x + 10, y + 36);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); setText(k.g.color);
    doc.text(k.g.text, x + 10, y + 52);
  });
  y += 62 + 22;

  /* ── Bookings over time: one bar per day ── */
  heading("Bookings Over Time", y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); setText(MUTED);
  doc.text("Total bookings per day, all modes", M, y + 12);
  const chartTop = y + 26, chartH = 80, chartX = M + 26, chartW = W - 26;
  const totals = report.daily.map(d => MODES.reduce((s, m) => s + d[m], 0));
  const peak = Math.max(...totals, 0);
  // Round the axis top up to a tidy number so the gridline labels are whole.
  const axisMax = peak <= 4 ? 4 : Math.ceil(peak / 4) * 4;

  doc.setFontSize(7); setText(MUTED); doc.setDrawColor(...BORDER); doc.setLineWidth(0.5);
  for (let g = 0; g <= 4; g++) {
    const gy = chartTop + chartH - (chartH * g) / 4;
    doc.line(chartX, gy, chartX + chartW, gy);
    doc.text(String(Math.round((axisMax * g) / 4)), chartX - 6, gy + 2.5, { align: "right" });
  }
  if (totals.length > 0) {
    const slot = chartW / totals.length;
    const barW = Math.max(0.8, slot * 0.7);
    doc.setFillColor(...NAVY);
    totals.forEach((n, i) => {
      if (n === 0) return;
      const h = (n / axisMax) * chartH;
      doc.rect(chartX + i * slot + (slot - barW) / 2, chartTop + chartH - h, barW, h, "F");
    });
    doc.setFontSize(7); setText(MUTED);
    doc.text(report.daily[0].d, chartX, chartTop + chartH + 12);
    doc.text(report.daily[report.daily.length - 1].d, chartX + chartW, chartTop + chartH + 12, { align: "right" });
  }
  if (peak === 0) {
    doc.setFontSize(9); setText(MUTED);
    doc.text("No bookings in this period", chartX + chartW / 2, chartTop + chartH / 2, { align: "center" });
  }
  y = chartTop + chartH + 38;

  /* ── By mode ── */
  heading("By Mode", y);
  y += 10;
  const modeCols = [M + 10, M + 240, M + 340, M + W - 10];   // mode, bookings, share, revenue (right-aligned)
  doc.setFillColor(...LIGHT_BG); doc.rect(M, y, W, 20, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(7); setText(MUTED);
  doc.text("MODE", modeCols[0], y + 13);
  doc.text("BOOKINGS", modeCols[1], y + 13, { align: "right" });
  doc.text("SHARE", modeCols[2], y + 13, { align: "right" });
  doc.text("REVENUE", modeCols[3], y + 13, { align: "right" });
  y += 20;
  for (const m of MODES) {
    const n = report.bookingsByMode[m];
    const share = report.totalBookings ? ((n / report.totalBookings) * 100).toFixed(1) : "0.0";
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); setText(NAVY);
    doc.text(MODE_LABEL[m], modeCols[0], y + 15);
    doc.setFont("helvetica", "normal");
    doc.text(n.toLocaleString("en-US"), modeCols[1], y + 15, { align: "right" });
    setText(MUTED); doc.text(`${share}%`, modeCols[2], y + 15, { align: "right" });
    setText(NAVY); doc.setFont("helvetica", "bold");
    doc.text(tk(report.revenueByMode[m]), modeCols[3], y + 15, { align: "right" });
    y += 22;
    rule(y);
  }
  y += 22;

  /* ── Top routes ── */
  heading("Top Routes", y);
  y += 10;
  const cols = { rank: M + 10, route: M + 30, mode: M + 285, bookings: M + 385, revenue: M + 465, growth: M + W - 10 };
  doc.setFillColor(...LIGHT_BG); doc.rect(M, y, W, 20, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(7); setText(MUTED);
  doc.text("#", cols.rank, y + 13);
  doc.text("ROUTE", cols.route, y + 13);
  doc.text("MODE", cols.mode, y + 13);
  doc.text("BOOKINGS", cols.bookings, y + 13, { align: "right" });
  doc.text("REVENUE", cols.revenue, y + 13, { align: "right" });
  doc.text("GROWTH", cols.growth, y + 13, { align: "right" });
  y += 20;
  if (report.topRoutes.length === 0) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); setText(MUTED);
    doc.text("No bookings in this period.", M + 10, y + 18);
    y += 28;
  }
  report.topRoutes.forEach((r, i) => {
    // A long route list never runs off the page: start a fresh one instead.
    if (y > pageH - M - 60) { doc.addPage(); y = M; }
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); setText(MUTED);
    doc.text(String(i + 1), cols.rank, y + 15);
    doc.setFont("helvetica", "bold"); setText(NAVY);
    doc.text(safe(`${r.from} to ${r.to}`), cols.route, y + 15, { maxWidth: 240 });
    doc.setFont("helvetica", "normal"); setText(MUTED);
    doc.text(MODE_LABEL[r.mode], cols.mode, y + 15);
    setText(NAVY);
    doc.text(r.bookings.toLocaleString("en-US"), cols.bookings, y + 15, { align: "right" });
    doc.text(tk(r.revenue), cols.revenue, y + 15, { align: "right" });
    const g = r.growthPct === null ? { text: "New", color: MUTED } : { text: `${r.growthPct >= 0 ? "+" : ""}${r.growthPct.toFixed(1)}%`, color: r.growthPct >= 0 ? GREEN : RED };
    setText(g.color); doc.setFont("helvetica", "bold");
    doc.text(g.text, cols.growth, y + 15, { align: "right" });
    y += 22;
    rule(y);
  });

  /* ── How the numbers are worked out ── */
  y += 22;
  // The note is ~50pt tall and the footer sits 22pt from the bottom: only
  // start a new page if it genuinely won't fit above the footer.
  if (y + 50 > pageH - 40) { doc.addPage(); y = M; }
  doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); setText(MUTED);
  doc.text("HOW THESE NUMBERS ARE WORKED OUT", M, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
  const notes = doc.splitTextToSize(
    "Bookings counts every booking made in the period, including ones cancelled later. Revenue counts what travellers paid " +
    "(fares plus booking fees) on bookings that were not cancelled; it is gross, not profit, and does not include cancellation " +
    "fees kept on cancelled bookings. Growth compares the period with the one immediately before it, of the same length, " +
    "and shows \"No prior-period data\" when that earlier period had no bookings.", W);
  doc.text(notes, M, y + 12);

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); setText(MUTED);
    doc.text(`Generated by Navora on ${dateText(end)}, ${timeText(end)}`, pageW / 2, pageH - 22, { align: "center" });
    if (pages > 1) doc.text(`Page ${p} of ${pages}`, M + W, pageH - 22, { align: "right" });
  }

  const stamp = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
  doc.save(`Navora-Report-${report.period}-${stamp}.pdf`);
}
