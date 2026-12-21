import { query } from "../db.js";
import { formatSeats } from "../routes/trips.js";

/**
 * Everything a ticket shows, for one booking, in one query.
 *
 * The emailed HTML, the PDF attachment, the Download button and the dashboard's
 * resend all read from this, so the four can't disagree about a seat number or
 * an amount. It mirrors the dashboard's TRIP_SELECT (routes/trips.js) and adds
 * what only a ticket needs: contact details, payment, and the traveller's
 * email preferences.
 *
 * Returns null when the ref doesn't exist. Ownership is the caller's check —
 * the email sender runs with no request, the HTTP routes compare `userId`.
 */
const TICKET_SELECT = `
  SELECT
    b.ref,
    b.user_id::text                               AS "userId",
    b.status,
    b.total_amount::float                         AS total,
    b.refundable,
    b.policy_hours                                AS "policyHours",
    b.boarding_point                              AS "boardingPoint",
    b.dropping_point                              AS "droppingPoint",
    b.contact_name                                AS "contactName",
    b.contact_phone                               AS "contactPhone",
    NULLIF(b.contact_email, '')                   AS "contactEmail",
    b.ticket_emailed_at                           AS "emailedAt",
    u.email                                       AS "accountEmail",
    u.full_name                                   AS "accountName",
    COALESCE(up.notify_email, TRUE)               AS "notifyEmail",
    COALESCE(up.language, 'en')                   AS language,
    r.mode,
    o.name                                        AS company,
    r.vehicle_name                                AS "vehicleName",
    r.vehicle_number                              AS "vehicleNumber",
    src.name AS "fromName", src.code AS "fromCode", src.city AS "fromCity", src.kind AS "fromKind",
    dst.name AS "toName",   dst.code AS "toCode",   dst.city AS "toCity",   dst.kind AS "toKind",
    to_char(t.travel_date, 'FMDD Mon YYYY')       AS date,
    to_char(r.departure_time, 'HH24:MI')          AS dep,
    to_char(r.arrival_time,   'HH24:MI')          AS arr,
    r.arrival_day_offset                          AS "dayOffset",
    fc.label                                      AS class,
    fc.unit_label,
    p.method                                      AS "payMethod",
    p.txn_ref                                     AS "txnRef",
    (
      SELECT json_agg(json_build_object('label', bs.seat_label, 'coach', bs.coach,
                                        'passenger', bs.passenger_name) ORDER BY bs.id)
        FROM booking_seats bs WHERE bs.booking_id = b.id
    )                                             AS seat_rows
  FROM bookings b
  JOIN users     u   ON u.id  = b.user_id
  LEFT JOIN user_preferences up ON up.user_id = b.user_id
  JOIN trips     t   ON t.id  = b.trip_id
  JOIN routes    r   ON r.id  = t.route_id
  JOIN operators o   ON o.id  = r.operator_id
  JOIN locations src ON src.id = r.origin_id
  JOIN locations dst ON dst.id = r.destination_id
  JOIN LATERAL (
    SELECT fc.* FROM booking_seats bs
      JOIN fare_classes fc ON fc.id = bs.fare_class_id
     WHERE bs.booking_id = b.id LIMIT 1
  ) fc ON TRUE
  LEFT JOIN LATERAL (
    SELECT method, txn_ref FROM payments WHERE booking_id = b.id ORDER BY id LIMIT 1
  ) p ON TRUE
  WHERE b.ref = $1
`;

const MODE_LABEL = { bus: "Bus Ticket", train: "Train Ticket", air: "Flight Ticket", launch: "Launch Ticket" };
const PAY_LABEL  = { card: "Card", bkash: "bKash", nagad: "Nagad", rocket: "Rocket" };

/** "07:00" → "7:00 AM", matching the frontend's to12Hour. */
const to12 = (hhmm) => {
  if (!hhmm) return "—";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

/** Journey length from the timetable, counting overnight arrivals. */
const duration = (dep, arr, dayOffset) => {
  const mins = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  let d = mins(arr) - mins(dep) + dayOffset * 1440;
  if (d < 0) d += 1440;
  return `${Math.floor(d / 60)}h ${String(d % 60).padStart(2, "0")}m`;
};

/** The big three-letter code on the ticket: the IATA code for airports,
 *  a stored code where one exists, otherwise the name's first letters. */
const shortCode = (code, name) => (code || name.replace(/[^A-Za-z]/g, "").slice(0, 3)).toUpperCase();

/** Under the big code: an airport gets its name and city ("Hazrat Shahjalal
 *  Intl, Dhaka") since the code alone already says DAC; everything else its
 *  plain name. */
const placeName = (kind, name, city) => (kind === "airport" && city ? `${name}, ${city}` : name);

export async function loadTicket(ref) {
  const { rows } = await query(TICKET_SELECT, [ref]);
  const row = rows[0];
  if (!row) return null;

  const seats = row.seat_rows ?? [];
  // Air and train store a name per seat; bus and launch only have the contact.
  const names = [...new Set(seats.map((s) => s.passenger).filter(Boolean))];
  const passenger = names.length ? names.join(", ") : (row.contactName || row.accountName);

  // A train or launch is known by its vessel ("Subarna Express", "MV
  // Kirtankhola-1"); a bus or flight by the company — as on the dashboard.
  const operator = ["train", "launch"].includes(row.mode) ? (row.vehicleName || row.company) : row.company;

  const details = [
    ["Operator", operator],
    ...(row.mode === "air" && row.vehicleNumber ? [["Flight", row.vehicleNumber]] : []),
    ...(row.mode === "train" && row.vehicleNumber ? [["Train No.", `#${row.vehicleNumber}`]] : []),
    ["Date", row.date],
    ["Class", row.class],
    [row.unit_label === "per cabin" ? "Selection" : "Seats", formatSeats(row) || "—"],
    ...(row.boardingPoint ? [["Boarding", row.boardingPoint]] : []),
    ...(row.droppingPoint ? [["Dropping", row.droppingPoint]] : []),
    ["Payment", `${PAY_LABEL[row.payMethod] ?? row.payMethod ?? "—"}${row.txnRef ? ` · ${row.txnRef}` : ""}`],
  ];

  return {
    ref: row.ref,
    userId: row.userId,
    status: row.status,
    mode: row.mode,
    modeLabel: MODE_LABEL[row.mode] ?? "Ticket",
    operator,
    fromCode: shortCode(row.fromCode, row.fromCity || row.fromName),
    toCode: shortCode(row.toCode, row.toCity || row.toName),
    fromName: placeName(row.fromKind, row.fromName, row.fromCity),
    toName: placeName(row.toKind, row.toName, row.toCity),
    date: row.date,
    dep: to12(row.dep),
    arr: to12(row.arr) + (row.dayOffset > 0 ? ` (+${row.dayOffset})` : ""),
    dur: duration(row.dep, row.arr, row.dayOffset),
    passenger,
    contactPhone: row.contactPhone,
    total: row.total,
    refundable: row.refundable,
    policyHours: row.policyHours,
    details,
    /* Where the ticket goes: the email typed on the booking form wins, since
       someone booking for a relative may want it sent to them; otherwise the
       account's own address. */
    recipient: row.contactEmail || row.accountEmail,
    notifyEmail: row.notifyEmail,
    language: row.language === "bn" ? "bn" : "en",
    emailedAt: row.emailedAt,
  };
}
