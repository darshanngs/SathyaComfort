function createCorsOptions(env = process.env) {
  const configuredOrigins = [env.CLIENT_URL, env.CLIENT_URLS]
    .filter(Boolean)
    .flatMap((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean));
  const allowedOrigins = new Set([
    ...configuredOrigins,
    // Keep the primary Render frontend working even if CLIENT_URL is unset.
    'https://sathyacomfort-1.onrender.com',
    ...(env.NODE_ENV === 'production' ? [] : ['http://localhost:5173', 'http://localhost:5175'])
  ]);
  const isDevelopmentLocalOrigin = (origin) => env.NODE_ENV !== 'production'
    && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || '');

  return {
    origin(origin, callback) {
      const allowed = !origin || allowedOrigins.has(origin) || isDevelopmentLocalOrigin(origin);
      if (!allowed) console.warn(`Blocked CORS request from origin: ${origin}`);
      callback(null, allowed);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    // Idempotency-Key is required by the customer booking POST preflight.
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Booking-Phone', 'Cache-Control']
  };
}

module.exports = { createCorsOptions };
