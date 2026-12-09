const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const DailyInventory = require('../models/DailyInventory');
const Guest = require('../models/Guest');
const HotelSettings = require('../models/HotelSettings');
const { quoteStay, reserveInventoryAtomic, releaseInventoryAtomic } = require('../services/inventoryService');
const { assessConfirmation } = require('../services/bookingLifecycle');
const { getBookingErrorResponse } = require('../utils/bookingErrors');
const { emitAdminEvent, emitBookingStatusUpdate, customerBookingEvents, publishInventoryUpdate } = require('../services/realtimeService');
const { makeConfirmationPdf } = require('../services/confirmationPdf');

function generateBookingId(checkIn) {
  const datePart = checkIn.replace(/-/g, '');
  const rand = Math.floor(100 + Math.random() * 900);
  return `SC-${datePart}-${Date.now().toString().slice(-4)}${rand}`;
}

function bookingResponse(booking, alreadyCreated = false) {
  return {
    booking,
    bookingId: booking.bookingId,
    bookingStatus: booking.bookingStatus,
    alreadyCreated,
    message: alreadyCreated
      ? 'This booking request was already saved. The existing booking has been returned.'
      : 'Your booking request has been submitted successfully. Our hotel management team will review your request and confirm it shortly.'
  };
}

exports.createBooking = async (req, res) => {
  const idempotencyKey = String(req.get('Idempotency-Key') || req.body.idempotencyKey || '').trim();
  if (!/^[\w-]{16,128}$/.test(idempotencyKey)) {
    return res.status(400).json({ message: 'Booking request token is missing or invalid. Please refresh the booking form and try again.' });
  }
  // A successful write followed by a lost HTTP response must not reserve rooms twice.
  const priorBooking = await Booking.findOne({ idempotencyKey });
  if (priorBooking) return res.status(200).json(bookingResponse(priorBooking, true));
  const { guestName, phone, email, city, specialRequests, roomType, numberOfRooms, guests, adults, childAges = [], checkIn, checkOut } = req.body;
  const roomsCount = Number(numberOfRooms || 1);
  if (!guestName || String(guestName).trim().length < 2) return res.status(400).json({ message: 'Please enter a valid guest name.' });
  if (!/^[+()0-9\s-]{10,16}$/.test(String(phone || ''))) return res.status(400).json({ message: 'Please enter a valid mobile number.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (!['AC', 'NON_AC'].includes(roomType)) return res.status(400).json({ message: 'Please select a valid room type.' });
  if (!Number.isInteger(roomsCount) || roomsCount < 1 || roomsCount > 10) return res.status(400).json({ message: 'Room quantity must be between 1 and 10.' });
  if (!Array.isArray(childAges) || childAges.length > 4 || childAges.some((age) => !Number.isInteger(Number(age)) || Number(age) < 0 || Number(age) > 17)) return res.status(400).json({ message: 'Please enter valid child ages.' });
  if (adults !== undefined && (!Number.isInteger(Number(adults)) || Number(adults) < 1 || Number(adults) > 20)) return res.status(400).json({ message: 'Please enter a valid number of adults.' });

  const session = await mongoose.startSession();
  try {
    let createdBooking;
    await session.withTransaction(async () => {
      const quote = await quoteStay({ checkIn, checkOut, roomType, numberOfRooms: roomsCount, guests, adults, childAges, session });
      if (!quote.available) {
        throw new Error(`Only ${quote.minAvailable} ${roomType} room(s) available for selected dates.`);
      }

      await reserveInventoryAtomic({
        dates: quote.reservedDates,
        roomType,
        numberOfRooms: roomsCount,
        session
      });

      const holdMins = Number(process.env.PENDING_HOLD_MINUTES || 120);
      const holdExpiresAt = new Date(Date.now() + holdMins * 60 * 1000);

      const [booking] = await Booking.create(
        [
          {
            idempotencyKey,
            bookingId: generateBookingId(checkIn),
            guestName,
            phone,
            email,
            city,
            specialRequests,
            roomType,
            numberOfRooms: roomsCount,
            guests: Number(guests || Number(adults || 2) + (Array.isArray(childAges) ? childAges.length : 0)),
            adults: Number(adults || 2),
            children: Array.isArray(childAges) ? childAges.length : 0,
            childAges: Array.isArray(childAges) ? childAges.map(Number) : [],
            checkIn,
            checkOut,
            nights: quote.nights,
            reservedDates: quote.reservedDates,
            nightlyBreakdown: quote.nightlyBreakdown,
            subTotal: quote.subTotal,
            gstRate: quote.gstRate,
            gstAmount: quote.gstAmount,
            totalAmount: quote.totalAmount,
            bookingStatus: 'PENDING',
            holdExpiresAt
          }
        ],
        { session }
      );

      await Guest.findOneAndUpdate(
        { phone },
        { $set: { name: guestName, email, city, lastBookingId: booking.bookingId }, $inc: { totalBookings: 1 } },
        { upsert: true, new: true, session }
      );

      createdBooking = booking;
    });

    emitAdminEvent('booking:created', { bookingId: createdBooking.bookingId, bookingStatus: createdBooking.bookingStatus });
    emitBookingStatusUpdate(createdBooking.bookingId, createdBooking.bookingStatus);
    await publishInventoryUpdate(createdBooking.reservedDates);

    res.status(201).json(bookingResponse(createdBooking));
  } catch (err) {
    // Concurrent retries can race the initial lookup; recover the first committed booking.
    if (err.code === 11000) {
      const existing = await Booking.findOne({ idempotencyKey });
      if (existing) return res.status(200).json(bookingResponse(existing, true));
    }
    console.error('Booking creation failed:', err);
    const response = getBookingErrorResponse(err, 'Booking could not be saved because of a server or database error. Please try again.');
    res.status(response.status).json({ message: response.message });
  } finally {
    session.endSession();
  }
};

exports.getBookingById = async (req, res) => {
  res.set('Cache-Control', 'no-store, private');
  const bookingId = String(req.params.id || '').trim().toUpperCase();
  const booking = await Booking.findOne({ bookingId });
  if (!booking) {
    console.warn(`Booking lookup returned 404 for reference ${bookingId || '(empty)'}.`);
    return res.status(404).json({ message: 'Booking not found.' });
  }
  // Keep the guest's phone number out of URLs, browser history and proxy access logs.
  const suppliedPhone = String(req.get('X-Booking-Phone') || '').replace(/\D/g, '');
  const storedPhone = String(booking.phone || '').replace(/\D/g, '');
  if (!suppliedPhone || suppliedPhone !== storedPhone) {
    console.warn(`Booking lookup phone verification failed for reference ${bookingId}.`);
    return res.status(403).json({ message: 'Enter the mobile number used for this booking to view its details.' });
  }
  res.json({ booking });
};

exports.downloadConfirmationPdf = async (req, res) => {
  res.set('Cache-Control', 'private, no-store, no-cache');
  const bookingId = String(req.params.id || '').trim().toUpperCase();
  const booking = await Booking.findOne({ bookingId }).lean();
  if (!booking) return res.status(404).json({ message: 'Booking not found.' });

  const suppliedPhone = String(req.get('X-Booking-Phone') || '').replace(/\D/g, '');
  const storedPhone = String(booking.phone || '').replace(/\D/g, '');
  if (!suppliedPhone || suppliedPhone !== storedPhone) {
    return res.status(403).json({ message: 'Enter the mobile number used for this booking to download its confirmation.' });
  }
  if (booking.bookingStatus !== 'CONFIRMED') {
    return res.status(409).json({ message: 'A confirmation PDF is available only for confirmed bookings.' });
  }

  try {
    const settings = await HotelSettings.findOne({ singletonKey: 'PRIMARY' }).lean();
    const pdf = makeConfirmationPdf(booking, settings || {});
    res.status(200).type('application/pdf');
    res.set('Content-Disposition', `attachment; filename="Sathya-Comfort-${booking.bookingId}.pdf"`);
    return res.send(pdf);
  } catch (error) {
    console.error(`Confirmation PDF generation failed for ${bookingId}:`, error);
    return res.status(500).json({ message: 'The booking is confirmed, but its PDF could not be generated. Please retry the download.' });
  }
};

exports.bookingStatusEvents = async (req, res) => {
  const bookingId = String(req.params.id || '').trim().toUpperCase();
  const booking = await Booking.findOne({ bookingId });
  if (!booking) return res.status(404).json({ message: 'Booking not found.' });

  const suppliedPhone = String(req.get('X-Booking-Phone') || '').replace(/\D/g, '');
  const storedPhone = String(booking.phone || '').replace(/\D/g, '');
  if (!suppliedPhone || suppliedPhone !== storedPhone) {
    return res.status(403).json({ message: 'Enter the mobile number used for this booking to view its details.' });
  }

  res.set('Cache-Control', 'no-store, private');
  customerBookingEvents(req, res, booking);
};

exports.confirmBooking = async (req, res) => {
  const bookingId = String(req.params.id || '').trim().toUpperCase();
  const session = await mongoose.startSession();
  try {
    let booking;
    let alreadyConfirmed = false;
    await session.withTransaction(async () => {
      const existing = await Booking.findOne({ bookingId }).session(session);
      const assessment = assessConfirmation(existing, new Date());
      if (!assessment.ok) {
        const error = new Error(`Booking ${bookingId}: ${assessment.message}`);
        error.statusCode = assessment.statusCode;
        throw error;
      }
      if (assessment.alreadyConfirmed) {
        booking = existing;
        alreadyConfirmed = true;
        return;
      }
      const now = new Date();
      const inventory = await DailyInventory.find({ date: { $in: assessment.dates }, roomType: existing.roomType })
        .session(session).select('date bookedRooms').lean();
      const byDate = new Map(inventory.map((item) => [item.date, item]));
      const missingReservationDates = assessment.dates.filter((date) => !byDate.has(date) || byDate.get(date).bookedRooms < existing.numberOfRooms);
      if (missingReservationDates.length) {
        const error = new Error(`Booking ${bookingId} does not have its room hold recorded for ${missingReservationDates.join(', ')}. No inventory was changed; review these dates before confirming.`);
        error.statusCode = 409;
        throw error;
      }

      booking = await Booking.findOneAndUpdate(
        { _id: existing._id, bookingStatus: existing.bookingStatus, inventoryReleased: { $ne: true }, $or: [{ holdExpiresAt: null }, { holdExpiresAt: { $gt: now } }] },
        { $set: { bookingStatus: 'CONFIRMED', confirmedBy: req.admin?._id || null, confirmedAt: now, holdExpiresAt: null } },
        { new: true, session }
      );
      if (!booking) {
        const error = new Error(`Booking ${bookingId} changed while confirmation was in progress. Refresh the booking and check its current status.`);
        error.statusCode = 409;
        throw error;
      }
    });
    if (!alreadyConfirmed) {
      emitAdminEvent('booking:updated', { bookingId: booking.bookingId, bookingStatus: booking.bookingStatus });
      emitAdminEvent('booking:confirmed', { bookingId: booking.bookingId, bookingStatus: booking.bookingStatus });
      emitBookingStatusUpdate(booking.bookingId, booking.bookingStatus);
      await publishInventoryUpdate(booking.reservedDates);
    }
    let confirmationPdfGenerated = false;
    let confirmationPdfError;
    try {
      const settings = await HotelSettings.findOne({ singletonKey: 'PRIMARY' }).lean();
      makeConfirmationPdf(booking.toObject ? booking.toObject() : booking, settings || {});
      const pdfUpdatedBooking = await Booking.findOneAndUpdate(
        { bookingId, bookingStatus: 'CONFIRMED' },
        { $set: { confirmationPdfStatus: 'GENERATED', confirmationPdfGeneratedAt: new Date(), confirmationPdfError: '' } },
        { new: true }
      );
      if (!pdfUpdatedBooking) throw new Error('The confirmed booking changed before its PDF status could be saved.');
      booking = pdfUpdatedBooking;
      confirmationPdfGenerated = true;
    } catch (pdfError) {
      // Confirmation is already committed. PDF failure must never revert it.
      console.error(`Confirmation PDF generation failed for ${bookingId}:`, pdfError);
      confirmationPdfError = 'Booking is confirmed, but the PDF could not be generated. Retry PDF generation from the admin dashboard.';
      try {
        booking = await Booking.findOneAndUpdate(
          { bookingId, bookingStatus: 'CONFIRMED' },
          { $set: { confirmationPdfStatus: 'FAILED', confirmationPdfError } },
          { new: true }
        ) || booking;
      } catch (statusError) {
        console.error(`Could not save PDF failure state for ${bookingId}:`, statusError);
      }
    }
    res.json({ booking, alreadyConfirmed, confirmationPdfGenerated, ...(confirmationPdfError ? { confirmationPdfError } : {}) });
  } catch (err) {
    console.error(`Booking confirmation failed for ${bookingId}:`, err);
    res.status(err.statusCode || 500).json({ message: err.statusCode ? err.message : 'Booking confirmation failed because of a server or database error. Check backend logs for details.' });
  }
  finally { session.endSession(); }
};
exports.rejectOrCancelBooking = (targetStatus) => async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let updated;
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ bookingId: req.params.id }).session(session);
      if (!booking) throw new Error('Booking not found.');
      if (booking.bookingStatus === targetStatus) throw new Error(`Booking is already ${targetStatus.toLowerCase()}.`);
      if (['REJECTED', 'CANCELLED', 'COMPLETED'].includes(booking.bookingStatus)) throw new Error(`Cannot change a ${booking.bookingStatus.toLowerCase()} booking.`);
      if (targetStatus === 'REJECTED' && !['PENDING', 'PENDING_CONFIRMATION'].includes(booking.bookingStatus)) throw new Error('Only pending bookings can be rejected.');
      if (!booking.inventoryReleased) {
        await releaseInventoryAtomic({
          dates: booking.reservedDates,
          roomType: booking.roomType,
          numberOfRooms: booking.numberOfRooms,
          session
        });
        booking.inventoryReleased = true;
      }
      booking.bookingStatus = targetStatus;
      if (targetStatus === 'REJECTED') booking.rejectedBy = req.admin?._id || null;
      if (targetStatus === 'CANCELLED') booking.cancelledBy = req.admin?._id || null;
      booking.holdExpiresAt = null;
      await booking.save({ session });
      updated = booking;
    });

    emitAdminEvent('booking:updated', { bookingId: updated.bookingId, bookingStatus: updated.bookingStatus });
    emitAdminEvent(targetStatus === 'CANCELLED' ? 'booking:cancelled' : 'booking:rejected', { bookingId: updated.bookingId, bookingStatus: updated.bookingStatus });
    emitBookingStatusUpdate(updated.bookingId, updated.bookingStatus);
    await publishInventoryUpdate(updated.reservedDates);

    res.json({ booking: updated });
  } catch (err) {
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

exports.modifyBooking = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let updated;
    let previousDates = [];
    await session.withTransaction(async () => {
      const booking = await Booking.findOne({ bookingId: req.params.id }).session(session);
      if (!booking) throw new Error('Booking not found.');
      if (!['PENDING', 'CONFIRMED'].includes(booking.bookingStatus) || booking.inventoryReleased) throw new Error('Only active bookings can be modified.');
      previousDates = booking.reservedDates || [];
      const priorStatus = booking.bookingStatus;
      await releaseInventoryAtomic({ dates: booking.reservedDates, roomType: booking.roomType, numberOfRooms: booking.numberOfRooms, session });
      const next = {
        checkIn: req.body.checkIn || booking.checkIn, checkOut: req.body.checkOut || booking.checkOut,
        roomType: req.body.roomType || booking.roomType,
        numberOfRooms: req.body.numberOfRooms === undefined ? booking.numberOfRooms : Number(req.body.numberOfRooms),
        adults: req.body.adults === undefined ? booking.adults : Number(req.body.adults),
        childAges: req.body.childAges === undefined ? booking.childAges : req.body.childAges.map(Number)
      };
      const quote = await quoteStay({ ...next, guests: next.adults + next.childAges.length, session });
      if (!quote.available) throw new Error(`Only ${quote.minAvailable} ${next.roomType} room(s) available for selected dates.`);
      await reserveInventoryAtomic({ dates: quote.reservedDates, roomType: next.roomType, numberOfRooms: next.numberOfRooms, session });
      Object.assign(booking, { ...next, guests: next.adults + next.childAges.length, children: next.childAges.length, nights: quote.nights, reservedDates: quote.reservedDates, nightlyBreakdown: quote.nightlyBreakdown, subTotal: quote.subTotal, gstRate: quote.gstRate, gstAmount: quote.gstAmount, totalAmount: quote.totalAmount, bookingStatus: priorStatus });
      if (priorStatus === 'CONFIRMED') booking.holdExpiresAt = null;
      await booking.save({ session }); updated = booking;
    });
    emitAdminEvent('booking:updated', { bookingId: updated.bookingId, bookingStatus: updated.bookingStatus });
    await publishInventoryUpdate([...new Set([...previousDates, ...(updated.reservedDates || [])])]);
    res.json({ booking: updated });
  } catch (err) { res.status(400).json({ message: err.message }); }
  finally { session.endSession(); }
};
