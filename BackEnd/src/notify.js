/**
 * Writes one row to the admin notification feed (admin_notifications) that
 * the panel's bell dropdown reads from. Call sites pass whichever "runner"
 * fits their context — `client.query.bind(client)` inside an open booking
 * transaction so the notification commits or rolls back with the booking, or
 * the plain pool `query` for a one-off action like a cancellation.
 */
export async function notifyAdmins(runner, type, message, bookingRef = null) {
  await runner(
    `INSERT INTO admin_notifications (type, message, booking_ref) VALUES ($1, $2, $3)`,
    [type, message, bookingRef]
  );
}
