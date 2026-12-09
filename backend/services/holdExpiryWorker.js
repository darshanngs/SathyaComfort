const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const { releaseInventoryAtomic } = require('./inventoryService');
const { emitAdminEvent, emitBookingStatusUpdate, publishInventoryUpdate } = require('./realtimeService');

async function releaseExpiredHolds() {
  const expired = await Booking.find({
    bookingStatus: { $in: ['PENDING', 'PENDING_CONFIRMATION'] },
    holdExpiresAt: { $ne: null, $lte: new Date() },
    inventoryReleased: false
  });

  for (const booking of expired) {
    const session = await mongoose.startSession();
    try {
      let released;
      await session.withTransaction(async () => {
        const fresh = await Booking.findById(booking._id).session(session);
        if (!fresh || fresh.inventoryReleased || !['PENDING', 'PENDING_CONFIRMATION'].includes(fresh.bookingStatus) || !fresh.holdExpiresAt || fresh.holdExpiresAt > new Date()) return;
        await releaseInventoryAtomic({
          dates: fresh.reservedDates,
          roomType: fresh.roomType,
          numberOfRooms: fresh.numberOfRooms,
          session
        });
        fresh.bookingStatus = 'CANCELLED';
        fresh.inventoryReleased = true;
        await fresh.save({ session });
        released = fresh.toObject();
      });
      if (released) {
        emitAdminEvent('booking:updated', { bookingId: released.bookingId, bookingStatus: released.bookingStatus });
        emitAdminEvent('booking:cancelled', { bookingId: released.bookingId, bookingStatus: released.bookingStatus });
        emitBookingStatusUpdate(released.bookingId, released.bookingStatus);
        await publishInventoryUpdate(released.reservedDates);
      }
    } catch (err) {
      console.error('Hold release error:', err.message);
    } finally {
      session.endSession();
    }
  }
}

function startHoldExpiryScheduler() {
  const timer = setInterval(() => {
    releaseExpiredHolds().catch((err) => console.error('Hold expiry worker failed:', err.message));
  }, 60 * 1000);
  timer.unref();
  return timer;
}

module.exports = { startHoldExpiryScheduler, releaseExpiredHolds };
