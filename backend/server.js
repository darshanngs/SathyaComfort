require('dotenv').config();
require('express-async-errors');
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const { createCorsOptions } = require('./config/cors');
const apiRoutes = require('./routes/apiRoutes');
const { startHoldExpiryScheduler } = require('./services/holdExpiryWorker');

const app = express();
const server = http.createServer(app);
server.timeout = 0;

app.use(helmet());
const corsOptions = createCorsOptions(process.env);
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300 });
app.use('/api', limiter);

app.get('/', (_req, res) => res.json({ service: 'Sathya Comfort API', api: '/api', health: '/api/health' }));
app.get('/api/health', async (_req, res) => {
  const mongoose = require('mongoose');
  const connected = mongoose.connection.readyState === 1;
  let database = connected ? 'connected' : 'disconnected';
  if (connected) {
    try {
      await mongoose.connection.db.admin().ping();
    } catch (error) {
      database = 'unavailable';
    }
  }
  const healthy = database === 'connected';
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', service: 'Sathya Comfort API', database });
});
app.use('/api', apiRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
});

const PORT = Number(process.env.PORT || 5000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`Invalid PORT "${process.env.PORT}". Set PORT to an integer between 1 and 65535.`);
  process.exit(1);
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('REPLACE_WITH_') || process.env.JWT_SECRET.length < 32) {
  console.error('Set a unique JWT_SECRET of at least 32 characters in backend/.env.');
  process.exit(1);
}
let holdExpiryTimer;
let shuttingDown = false;
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Cannot start Sathya Comfort API: port ${PORT} is already in use. Another process is listening there. Stop only the Sathya Comfort backend instance you started, or identify the process with: Get-NetTCPConnection -LocalPort ${PORT} -State Listen | Select-Object -ExpandProperty OwningProcess. Do not terminate an unknown process.`);
  } else {
    console.error('HTTP server failed to start:', error);
  }
  process.exitCode = 1;
  if (holdExpiryTimer) clearInterval(holdExpiryTimer);
  const finish = async () => {
    try { await require('mongoose').disconnect(); }
    finally { process.exit(1); }
  };
  if (server.listening) server.close(finish);
  else finish();
});

connectDB()
  .then(() => {
    holdExpiryTimer = startHoldExpiryScheduler();
    server.listen(PORT, '0.0.0.0', () => console.log(`Sathya Comfort API listening on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Database connection failed:', err.message);
    process.exit(1);
  });

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; closing Sathya Comfort API.`);
  if (holdExpiryTimer) clearInterval(holdExpiryTimer);
  server.close(async () => {
    try { await require('mongoose').disconnect(); }
    finally { process.exit(0); }
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

module.exports = { app, server };
