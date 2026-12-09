const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { enumerateStayNights } = require('../services/inventoryService');
const { assessConfirmation } = require('../services/bookingLifecycle');
const { getBookingErrorResponse } = require('../utils/bookingErrors');
const backendDates = require('../utils/stayDates');

let frontendDates;
test('load frontend date helpers for parity checks', async () => {
  frontendDates = await import(pathToFileURL(path.resolve(__dirname, '../../frontend/src/utils/stayDates.js')));
});

test('night enumeration includes check-in and excludes checkout', () => {
  assert.deepEqual(enumerateStayNights('2026-12-02', '2026-12-03'), ['2026-12-02']);
  assert.deepEqual(enumerateStayNights('2026-12-02', '2026-12-05'), ['2026-12-02', '2026-12-03', '2026-12-04']);
});

test('night enumeration crosses month and year boundaries', () => {
  assert.deepEqual(enumerateStayNights('2026-01-30', '2026-02-02'), ['2026-01-30', '2026-01-31', '2026-02-01']);
  assert.deepEqual(enumerateStayNights('2026-12-30', '2027-01-03'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
});

test('invalid dates, same-day checkout, and reverse ranges are rejected', () => {
  for (const [checkIn, checkOut] of [
    ['2026-12-02', '2026-12-02'],
    ['2026-12-03', '2026-12-02'],
    ['2026-02-30', '2026-03-01'],
    ['2026-12-02T00:00:00Z', '2026-12-03']
  ]) assert.throws(() => enumerateStayNights(checkIn, checkOut));
});

test('frontend and backend calendar addition agree on month and year changes', () => {
  assert.equal(frontendDates.addCalendarDays('2026-01-31', 1), '2026-02-01');
  assert.equal(frontendDates.addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.equal(frontendDates.isISODate('2026-02-30'), false);
  assert.equal(frontendDates.addCalendarDays('2026-12-06', 1), '2026-12-07');
});

test('frontend and backend date validators agree, while empty fields stay quiet until validation is requested', () => {
  const cases = [
    ['', '', 'Choose valid check-in and check-out dates.'],
    ['2026-12-02', '2026-12-02', 'Check-out date must be after check-in date.'],
    ['2026-12-03', '2026-12-02', 'Check-out date must be after check-in date.'],
    ['2026-12-02', '2026-12-05', '']
  ];
  for (const [checkIn, checkOut, expected] of cases) {
    assert.equal(frontendDates.stayDateError(checkIn, checkOut, '2026-12-02'), expected);
    assert.equal(backendDates.stayDatePairError(checkIn, checkOut), expected === 'Choose valid check-in and check-out dates.'
      ? 'Please choose valid check-in and check-out dates.'
      : expected);
  }
  assert.equal(frontendDates.stayDateError('2026-12-01', '2026-12-03', '2026-12-02'), 'Check-in date cannot be in the past.');
  assert.equal(backendDates.pastCheckInError('2026-12-01', new Date('2026-12-02T06:00:00Z')), 'Check-in date cannot be in the past.');
});

test('confirmation state accepts valid active holds and is idempotent after confirmation', () => {
  const active = {
    bookingStatus: 'PENDING', roomType: 'AC', numberOfRooms: 1,
    checkIn: '2026-12-06', checkOut: '2026-12-08',
    reservedDates: ['2026-12-06', '2026-12-07'],
    inventoryReleased: false, holdExpiresAt: new Date('2026-12-05T00:00:00Z')
  };
  assert.deepEqual(assessConfirmation(active, new Date('2026-12-04T00:00:00Z')), {
    ok: true, alreadyConfirmed: false, dates: ['2026-12-06', '2026-12-07']
  });
  assert.equal(assessConfirmation({ ...active, bookingStatus: 'CONFIRMED' }).alreadyConfirmed, true);
  const now = new Date('2026-12-04T00:00:00Z');
  assert.match(assessConfirmation({ ...active, holdExpiresAt: new Date('2026-12-03T00:00:00Z') }, now).message, /expired/);
  assert.match(assessConfirmation({ ...active, inventoryReleased: true }, now).message, /no longer holds rooms/);
  assert.match(assessConfirmation({ ...active, reservedDates: [] }, now).message, /incomplete inventory reservation/);
});

test('date validation and inventory infrastructure failures return different API errors', () => {
  assert.deepEqual(getBookingErrorResponse(new Error('Check-out date must be after check-in date.')), {
    status: 400, message: 'Check-out date must be after check-in date.'
  });
  assert.deepEqual(getBookingErrorResponse(new Error('Only 0 AC room(s) available for selected dates.')), {
    status: 409, message: 'Only 0 AC room(s) available for selected dates.'
  });
  assert.deepEqual(getBookingErrorResponse(Object.assign(new Error('network detail'), { name: 'MongoServerSelectionError' })), {
    status: 503, message: 'The hotel database is temporarily unavailable. Please try again shortly.'
  });
});
