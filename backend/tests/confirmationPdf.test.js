const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');
const Booking = require('../models/Booking');
const HotelSettings = require('../models/HotelSettings');
const { downloadConfirmationPdf } = require('../controllers/bookingController');
const { makeConfirmationPdf } = require('../services/confirmationPdf');

test('confirmation PDF is a valid PDF containing confirmed booking details and hotel branding', () => {
  const buffer = makeConfirmationPdf({
    bookingId: 'SC-TEST-123456',
    bookingStatus: 'CONFIRMED',
    guestName: 'Test Guest',
    phone: '9999999999',
    email: 'guest@example.com',
    roomType: 'AC',
    numberOfRooms: 2,
    adults: 3,
    children: 1,
    checkIn: '2027-01-10',
    checkOut: '2027-01-12',
    nights: 2,
    nightlyBreakdown: [{ ratePerRoom: 1500 }],
    subTotal: 6000,
    gstRate: 5,
    gstAmount: 300,
    totalAmount: 6300,
    confirmedAt: '2027-01-01T00:00:00.000Z'
  }, {});
  const pdf = buffer.toString('ascii');
  assert.equal(pdf.startsWith('%PDF-1.4'), true);
  assert.match(pdf, /Hotel Sathya Comfort/);
  assert.match(pdf, /SC-TEST-123456/);
  assert.match(pdf, /Test Guest/);
  assert.match(pdf, /9999999999/);
  assert.match(pdf, /BOOKING STATUS: CONFIRMED/);
  assert.match(pdf, /INR 6,300\.00/);
  assert.match(pdf, /startxref\n\d+\n%%EOF/);
});

test('confirmation PDF endpoint requires the booking phone and a confirmed booking', async (t) => {
  const booking = {
    bookingId: 'SC-TEST-SECURE', bookingStatus: 'CONFIRMED', guestName: 'Test Guest',
    phone: '9999999999', email: 'guest@example.com', roomType: 'AC', numberOfRooms: 1,
    adults: 2, children: 0, checkIn: '2027-01-10', checkOut: '2027-01-11', nights: 1,
    nightlyBreakdown: [{ ratePerRoom: 1000 }], subTotal: 1000, gstRate: 5,
    gstAmount: 50, totalAmount: 1050, confirmedAt: '2027-01-01T00:00:00.000Z'
  };
  const originalBookingFindOne = Booking.findOne;
  const originalSettingsFindOne = HotelSettings.findOne;
  Booking.findOne = () => ({ lean: async () => booking });
  HotelSettings.findOne = () => ({ lean: async () => null });

  const app = express();
  app.get('/api/bookings/:id/confirmation.pdf', downloadConfirmationPdf);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    Booking.findOne = originalBookingFindOne;
    HotelSettings.findOne = originalSettingsFindOne;
    await new Promise((resolve) => server.close(resolve));
  });
  const url = `http://127.0.0.1:${server.address().port}/api/bookings/${booking.bookingId}/confirmation.pdf`;
  const denied = await fetch(url, { headers: { 'X-Booking-Phone': '0000000000' } });
  assert.equal(denied.status, 403);
  const pdfResponse = await fetch(url, { headers: { 'X-Booking-Phone': booking.phone } });
  assert.equal(pdfResponse.status, 200);
  assert.match(pdfResponse.headers.get('content-type'), /application\/pdf/);
  const pdfBytes = Buffer.from(await pdfResponse.arrayBuffer());
  assert.equal(pdfBytes.toString('ascii').startsWith('%PDF-1.4'), true);
  booking.bookingStatus = 'PENDING';
  const pendingResponse = await fetch(url, { headers: { 'X-Booking-Phone': booking.phone } });
  assert.equal(pendingResponse.status, 409);
});
