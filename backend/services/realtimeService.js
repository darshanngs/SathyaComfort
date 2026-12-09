const DailyInventory = require('../models/DailyInventory');

const publicClients = new Set();
const adminClients = new Set();
const customerBookingClients = new Map();

function sendEvent(response, event, payload) {
  if (response.writableEnded || response.destroyed) return false;
  try {
    response.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

function openStream(req, res, clients, onClientRemoved) {
  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'private, no-store, no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.flushHeaders?.();
  res.write(': connected\n\n');
  clients.add(res);

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    clearInterval(heartbeat);
    clients.delete(res);
    onClientRemoved?.();
  };
  const heartbeat = setInterval(() => {
    if (!sendEvent(res, 'stream:heartbeat', { at: new Date().toISOString() })) {
      cleanup();
    }
  }, 25000);
  heartbeat.unref?.();

  req.on('close', cleanup);
}

function publicEvents(req, res) {
  openStream(req, res, publicClients);
}

function adminEvents(req, res) {
  openStream(req, res, adminClients);
}

function customerBookingEvents(req, res, booking) {
  const bookingId = booking.bookingId;
  let clients = customerBookingClients.get(bookingId);
  if (!clients) {
    clients = new Set();
    customerBookingClients.set(bookingId, clients);
  }
  openStream(req, res, clients, () => {
    if (!clients.size) customerBookingClients.delete(bookingId);
  });
  sendEvent(res, 'booking:status', { bookingId, bookingStatus: booking.bookingStatus });
}

function broadcast(clients, event, payload) {
  for (const client of clients) {
    if (!sendEvent(client, event, payload)) clients.delete(client);
  }
}

function emitAdminEvent(event, payload) {
  broadcast(adminClients, event, payload);
}

function emitBookingStatusUpdate(bookingId, bookingStatus) {
  const clients = customerBookingClients.get(bookingId);
  if (clients) broadcast(clients, 'booking:status', { bookingId, bookingStatus });
}

async function publishInventoryUpdate(dates, { ratesUpdated = false } = {}) {
  const dateList = [...new Set((dates || []).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))];
  if (!dateList.length) return;

  try {
    const inventory = await DailyInventory.find({ date: { $in: dateList }, roomType: { $in: ['AC', 'NON_AC'] } })
      .select('date roomType rate availableRooms')
      .lean();
    const byDate = new Map(dateList.map((date) => [date, { date }]));
    for (const item of inventory) {
      byDate.get(item.date)[item.roomType] = {
        rate: item.rate,
        availableRooms: item.availableRooms
      };
    }
    const payload = { dates: [...byDate.values()] };
    broadcast(publicClients, 'inventory:updated', payload);
    broadcast(adminClients, 'inventory:updated', payload);
    if (ratesUpdated) {
      broadcast(publicClients, 'rates:updated', payload);
      broadcast(adminClients, 'rates:updated', payload);
    }
  } catch (err) {
    // A realtime delivery failure must never undo a committed booking or inventory change.
    console.error('Realtime inventory publish failed:', err.message);
  }
}

module.exports = {
  publicEvents,
  adminEvents,
  emitAdminEvent,
  customerBookingEvents,
  emitBookingStatusUpdate,
  publishInventoryUpdate
};
