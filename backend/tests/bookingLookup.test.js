const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const Booking = require('../models/Booking');
const apiRoutes = require('../routes/apiRoutes');
const { emitBookingStatusUpdate } = require('../services/realtimeService');

test('booking details route requires the matching phone header and returns status', async () => {
  const originalFindOne = Booking.findOne;
  const savedBooking = {
    bookingId: 'SC-20261210-2101477',
    phone: '+1 (415) 555-0123',
    guestName: 'Test Guest',
    bookingStatus: 'PENDING'
  };
  Booking.findOne = async ({ bookingId }) => bookingId === savedBooking.bookingId ? savedBooking : null;

  const app = express();
  app.use('/api', apiRoutes);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/bookings/${savedBooking.bookingId}`;

    const noPhone = await fetch(baseUrl);
    assert.equal(noPhone.status, 403);

    const queryPhone = await fetch(`${baseUrl}?phone=%2B1%20%28415%29%20555-0123`);
    assert.equal(queryPhone.status, 403);

    const wrongPhone = await fetch(baseUrl, { headers: { 'X-Booking-Phone': '1111111111' } });
    assert.equal(wrongPhone.status, 403);

    const verified = await fetch(baseUrl, { headers: { 'X-Booking-Phone': '+1 (415) 555-0123' } });
    assert.equal(verified.status, 200);
    assert.equal(verified.url.includes('phone='), false);
    const body = await verified.json();
    assert.equal(body.booking.bookingId, savedBooking.bookingId);
    assert.equal(body.booking.bookingStatus, 'PENDING');

    savedBooking.bookingStatus = 'CONFIRMED';
    const confirmed = await fetch(baseUrl, { headers: { 'X-Booking-Phone': '+1 (415) 555-0123' } });
    assert.equal((await confirmed.json()).booking.bookingStatus, 'CONFIRMED');

    savedBooking.bookingStatus = 'CANCELLED';
    const cancelled = await fetch(baseUrl, { headers: { 'X-Booking-Phone': '+1 (415) 555-0123' } });
    assert.equal((await cancelled.json()).booking.bookingStatus, 'CANCELLED');

    const missing = await fetch(`${baseUrl}-missing`, { headers: { 'X-Booking-Phone': '+1 (415) 555-0123' } });
    assert.equal(missing.status, 404);
  } finally {
    Booking.findOne = originalFindOne;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('customer booking event stream verifies phone and emits status changes for that booking only', async () => {
  const originalFindOne = Booking.findOne;
  const savedBooking = {
    bookingId: 'SC-20261210-2101477',
    phone: '+1 (415) 555-0123',
    guestName: 'Test Guest',
    bookingStatus: 'PENDING'
  };
  Booking.findOne = async ({ bookingId }) => bookingId === savedBooking.bookingId ? savedBooking : null;
  const app = express();
  app.use('/api', apiRoutes);
  const server = app.listen(0, '127.0.0.1');
  const controller = new AbortController();
  let reader;
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/bookings/${savedBooking.bookingId}/events`;
    const denied = await fetch(url);
    assert.equal(denied.status, 403);

    const response = await fetch(url, { headers: { 'X-Booking-Phone': '+1 (415) 555-0123' }, signal: controller.signal });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/event-stream/);
    reader = response.body.getReader();
    let buffer = '';
    const readUntil = async (pattern) => {
      for (let tries = 0; tries < 5 && !pattern.test(buffer); tries += 1) {
        const chunk = await Promise.race([
          reader.read(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('SSE event timed out')), 1500))
        ]);
        buffer += new TextDecoder().decode(chunk.value || []);
      }
      assert.match(buffer, pattern);
      const result = buffer;
      buffer = '';
      return result;
    };
    const initial = await readUntil(/event: booking:status[\s\S]*?"bookingStatus":"PENDING"/);
    assert.match(initial, new RegExp(savedBooking.bookingId));

    savedBooking.bookingStatus = 'CONFIRMED';
    emitBookingStatusUpdate(savedBooking.bookingId, savedBooking.bookingStatus);
    const updated = await readUntil(/event: booking:status[\s\S]*?"bookingStatus":"CONFIRMED"/);
    assert.match(updated, new RegExp(savedBooking.bookingId));
  } finally {
    controller.abort();
    await reader?.cancel().catch(() => {});
    Booking.findOne = originalFindOne;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
