const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cors = require('cors');
const { createCorsOptions } = require('../config/cors');

test('booking idempotency header passes the browser CORS preflight', async () => {
  const app = express();
  const options = createCorsOptions({ NODE_ENV: 'development' });
  app.use(cors(options));
  app.options('*', cors(options));
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/bookings`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,idempotency-key,x-booking-phone'
      }
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.match(response.headers.get('access-control-allow-headers'), /Idempotency-Key/i);
    assert.match(response.headers.get('access-control-allow-headers'), /X-Booking-Phone/i);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('production CORS accepts only configured frontend origins', async () => {
  const options = createCorsOptions({
    NODE_ENV: 'production',
    CLIENT_URL: 'https://hotel.example',
    CLIENT_URLS: 'https://preview.example, https://other.example'
  });
  const check = (origin) => new Promise((resolve, reject) => {
    options.origin(origin, (error, allowed) => error ? reject(error) : resolve(allowed));
  });
  assert.equal(await check('https://hotel.example'), true);
  assert.equal(await check('https://preview.example'), true);
  assert.equal(await check('https://sathyacomfort-1.onrender.com'), true);
  assert.equal(await check('http://localhost:5173'), false);
});

test('production CORS handles primary frontend OPTIONS preflight without CLIENT_URL', async () => {
  const app = express();
  const options = createCorsOptions({ NODE_ENV: 'production' });
  app.use(cors(options));
  app.options('*', cors(options));
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/rooms/availability`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://sathyacomfort-1.onrender.com',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization'
      }
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://sathyacomfort-1.onrender.com');
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
