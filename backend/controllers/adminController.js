const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const Room = require('../models/Room');
const DailyInventory = require('../models/DailyInventory');
const Booking = require('../models/Booking');
const Guest = require('../models/Guest');
const HotelSettings = require('../models/HotelSettings');
const { ensureDailyInventory } = require('../services/inventoryService');
const { publishInventoryUpdate } = require('../services/realtimeService');

exports.login = async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: 'Username and password are required.' });
  const admin = await Admin.findOne({
    $or: [{ username: String(username).toLowerCase() }, { email: String(username).toLowerCase() }]
  });
  if (!admin || !admin.active || !(await admin.comparePassword(password))) {
    return res.status(401).json({ message: 'Invalid admin credentials.' });
  }
  const token = jwt.sign({ id: admin._id, role: admin.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '12h'
  });
  res.json({
    token,
    admin: { id: admin._id, name: admin.name, username: admin.username, email: admin.email, role: admin.role }
  });
};

exports.getDashboardStats = async (_req, res) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  await ensureDailyInventory(today, 'AC');
  await ensureDailyInventory(today, 'NON_AC');
  const todayInv = await DailyInventory.find({ date: today });

  const totalRooms = todayInv.reduce((s, x) => s + x.totalRooms, 0);
  const availableRoomsToday = todayInv.reduce((s, x) => s + x.availableRooms, 0);
  const occupiedRoomsToday = todayInv.reduce((s, x) => s + x.bookedRooms, 0);

  const [totalBookings, confirmedBookings, pendingBookings, activeBookings, todayCheckIns, todayCheckOuts] = await Promise.all([
    Booking.countDocuments(),
    Booking.countDocuments({ bookingStatus: 'CONFIRMED' }),
    Booking.countDocuments({ bookingStatus: { $in: ['PENDING', 'PENDING_CONFIRMATION'] } }),
    Booking.find({ bookingStatus: { $in: ['CONFIRMED', 'COMPLETED'] } }),
    Booking.countDocuments({ bookingStatus: 'CONFIRMED', checkIn: today }),
    Booking.countDocuments({ bookingStatus: 'CONFIRMED', checkOut: today })
  ]);

  const totalRevenue = activeBookings.reduce((s, b) => s + b.totalAmount, 0);

  res.json({
    today,
    totalRooms,
    acRoomsTotal: todayInv.find((x) => x.roomType === 'AC')?.totalRooms || 0,
    nonAcRoomsTotal: todayInv.find((x) => x.roomType === 'NON_AC')?.totalRooms || 0,
    availableRoomsToday,
    occupiedRoomsToday,
    totalBookings,
    confirmedBookings,
    pendingBookings,
    todayCheckIns,
    todayCheckOuts,
    totalRevenue
  });
};

exports.getInventoryRange = async (req, res) => {
  const { from, to } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(from || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(to || '')) || to < from) {
    return res.status(400).json({ message: 'Choose a valid date range.' });
  }
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  if ((end - start) / 86400000 > 90) return res.status(400).json({ message: 'Please select a range of 90 days or less.' });
  const rows = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const dt = d.toISOString().slice(0, 10);
    const ac = await ensureDailyInventory(dt, 'AC');
    const nonAc = await ensureDailyInventory(dt, 'NON_AC');
    rows.push({
      date: dt,
      acRate: ac.rate,
      acAvailable: ac.availableRooms,
      nonAcRate: nonAc.rate,
      nonAcAvailable: nonAc.availableRooms
    });
  }
  res.json({ dates: rows });
};

exports.updateDateInventoryAndRates = async (req, res) => {
  const { date, acRate, acAvailable, nonAcRate, nonAcAvailable } = req.body;
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return res.status(400).json({ message: 'Choose a valid date.' });
  }
  const updates = [
    { type: 'AC', rate: acRate, available: acAvailable },
    { type: 'NON_AC', rate: nonAcRate, available: nonAcAvailable }
  ];
  for (const item of updates) {
    if (item.rate !== undefined && (!Number.isFinite(Number(item.rate)) || Number(item.rate) < 0)) {
      return res.status(400).json({ message: `${item.type}: rate must be a non-negative number.` });
    }
    if (item.available !== undefined && (!Number.isInteger(Number(item.available)) || Number(item.available) < 0)) {
      return res.status(400).json({ message: `${item.type}: availability must be a non-negative whole number.` });
    }
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      for (const item of updates) {
        const inv = await ensureDailyInventory(date, item.type, session);
        if (item.rate !== undefined) inv.rate = Number(item.rate);
        if (item.available !== undefined) {
          // Preserve current reservations while setting this date's sellable availability.
          inv.totalRooms = Number(item.available) + inv.bookedRooms + inv.blockedRooms;
        }
        await inv.save({ session });
      }
    });
    await publishInventoryUpdate([date], { ratesUpdated: true });
    res.json({ message: `Saved rates and availability for ${date}` });
  } catch (err) {
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

exports.updateBaseRoom = async (req, res) => {
  const { roomType, totalRooms, basePrice, extraGuestCharge, active } = req.body;
  if (totalRooms !== undefined) {
    const capacity = Number(totalRooms);
    if (!Number.isInteger(capacity) || capacity < 0) return res.status(400).json({ message: 'Total physical inventory must be a non-negative whole number.' });
  }
  if (basePrice !== undefined && (!Number.isFinite(Number(basePrice)) || Number(basePrice) < 0)) return res.status(400).json({ message: 'Default rate must be a non-negative number.' });
  if (extraGuestCharge !== undefined && (!Number.isFinite(Number(extraGuestCharge)) || Number(extraGuestCharge) < 0)) return res.status(400).json({ message: 'Extra guest charge must be a non-negative number.' });
  const room = await Room.findOneAndUpdate(
    { roomType },
    { ...(totalRooms !== undefined && { totalRooms }), ...(basePrice !== undefined && { basePrice }), ...(extraGuestCharge !== undefined && { extraGuestCharge }), ...(active !== undefined && { active: Boolean(active) }) },
    { new: true, runValidators: true }
  );
  if (!room) return res.status(404).json({ message: 'Room category not found.' });
  res.json({ room });
};

exports.getAllBookings = async (req, res) => {
  const filter = req.query.status ? { bookingStatus: req.query.status } : {};
  const bookings = await Booking.find(filter).sort({ createdAt: -1 });
  res.json({ bookings });
};

exports.deleteBooking = async (req, res) => {
  const bookingId = String(req.params.id || '').toUpperCase();
  const deletedBooking = await Booking.findOneAndDelete({
    bookingId,
    bookingStatus: { $in: ['REJECTED', 'CANCELLED'] }
  });

  if (!deletedBooking) {
    const bookingExists = await Booking.exists({ bookingId });
    if (!bookingExists) return res.status(404).json({ message: 'Booking not found.' });
    return res.status(409).json({ message: 'Only rejected or cancelled bookings can be deleted.' });
  }

  res.json({ message: 'Booking deleted.', bookingId: deletedBooking.bookingId });
};

exports.getGuests = async (_req, res) => {
  const guests = await Guest.find().sort({ updatedAt: -1 });
  res.json({ guests });
};


exports.getRevenue = async (_req, res) => {
  const bookings = await Booking.find({ bookingStatus: 'CONFIRMED' }).sort({ createdAt: -1 });
  res.json({ payments: [], bookings, totalRevenue: bookings.reduce((sum, booking) => sum + booking.totalAmount, 0) });
};

exports.getSettings = async (_req, res) => {
  const settings = await HotelSettings.findOneAndUpdate(
    { singletonKey: 'PRIMARY' },
    { $setOnInsert: { singletonKey: 'PRIMARY' } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  res.json({ settings });
};

exports.updateSettings = async (req, res) => {
  const allowed = ['hotelName', 'tagline', 'phone', 'email', 'address', 'gstPercent', 'checkInTime', 'checkOutTime', 'facilities'];
  const update = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) update[key] = req.body[key];
  }
  if (update.gstPercent !== undefined && (Number(update.gstPercent) < 0 || Number(update.gstPercent) > 100)) {
    return res.status(400).json({ message: 'GST percentage must be between 0 and 100.' });
  }
  const settings = await HotelSettings.findOneAndUpdate(
    { singletonKey: 'PRIMARY' },
    { $set: update, $setOnInsert: { singletonKey: 'PRIMARY' } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  res.json({ settings, message: 'Hotel settings updated.' });
};

exports.getAllRooms = async (_req, res) => {
  const rooms = await Room.find().sort({ roomType: 1 });
  res.json({ rooms });
};
