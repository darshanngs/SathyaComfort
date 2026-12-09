const { enumerateStayNights } = require('./inventoryService');

function assessConfirmation(booking, now = new Date()) {
  if (!booking) return { ok: false, statusCode: 404, message: 'Booking was not found.' };
  if (booking.bookingStatus === 'CONFIRMED') return { ok: true, alreadyConfirmed: true, dates: booking.reservedDates || [] };
  if (!['PENDING', 'PENDING_CONFIRMATION'].includes(booking.bookingStatus)) {
    return { ok: false, statusCode: 409, message: `Booking is ${booking.bookingStatus}. Only pending bookings can be confirmed.` };
  }
  if (booking.inventoryReleased === true) {
    return { ok: false, statusCode: 409, message: 'This booking no longer holds rooms because its inventory was released. Review availability before creating a new reservation.' };
  }
  if (booking.holdExpiresAt && new Date(booking.holdExpiresAt) <= now) {
    return { ok: false, statusCode: 409, message: `The room hold expired at ${new Date(booking.holdExpiresAt).toISOString()}; it cannot be confirmed without a new availability check.` };
  }

  let dates;
  try {
    dates = enumerateStayNights(booking.checkIn, booking.checkOut);
  } catch {
    return { ok: false, statusCode: 409, message: 'This booking has invalid stay dates and needs manual review before confirmation.' };
  }
  const reservedDates = Array.isArray(booking.reservedDates) ? [...booking.reservedDates].sort() : [];
  if (reservedDates.length !== dates.length || [...dates].sort().some((date, index) => date !== reservedDates[index])) {
    return { ok: false, statusCode: 409, message: 'This booking has an incomplete inventory reservation record. No inventory was changed; review the booking and nightly inventory before confirming.' };
  }
  if (!['AC', 'NON_AC'].includes(booking.roomType) || !Number.isInteger(booking.numberOfRooms) || booking.numberOfRooms < 1) {
    return { ok: false, statusCode: 409, message: 'This booking has invalid room allocation details and needs manual review before confirmation.' };
  }
  return { ok: true, alreadyConfirmed: false, dates };
}

module.exports = { assessConfirmation };
