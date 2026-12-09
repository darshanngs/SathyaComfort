const Room = require('../models/Room');
const { quoteStay, enumerateStayNights, ensureDailyInventory } = require('../services/inventoryService');
const { getBookingErrorResponse } = require('../utils/bookingErrors');

exports.getRooms = async (_req, res) => {
  const rooms = await Room.find({ active: true }).sort({ roomType: 1 });
  res.json({ rooms });
};

exports.checkAvailability = async (req, res) => {
  try {
    const { checkIn, checkOut, roomType, numberOfRooms = 1, guests = 2, adults, childAges = '' } = req.query;
    const parsedChildAges = String(childAges).split(',').filter(Boolean).map(Number);
    const types = roomType ? [roomType] : ['AC', 'NON_AC'];
    const results = {};
    for (const type of types) {
      results[type] = await quoteStay({
        checkIn,
        checkOut,
        roomType: type,
        numberOfRooms: Number(numberOfRooms),
        guests: Number(guests),
        adults: adults === undefined ? undefined : Number(adults),
        childAges: parsedChildAges
      });
    }
    res.json({ checkIn, checkOut, results });
  } catch (err) {
    const response = getBookingErrorResponse(err, 'Room inventory could not be read from the database. Please try again shortly.');
    if (response.status >= 500) console.error('Availability query failed:', err);
    res.status(response.status).json({ message: response.message });
  }
};

exports.getDateRates = async (req, res) => {
  try {
    const { from, to } = req.query;
    const nights = enumerateStayNights(from, to);
    const items = [];
    for (const date of nights) {
      const ac = await ensureDailyInventory(date, 'AC');
      const nonAc = await ensureDailyInventory(date, 'NON_AC');
      const toPublicInventory = (inventory) => ({
        rate: inventory.rate,
        totalRooms: inventory.totalRooms,
        bookedRooms: inventory.bookedRooms,
        blockedRooms: inventory.blockedRooms,
        availableRooms: Math.max(0, inventory.totalRooms - inventory.bookedRooms - inventory.blockedRooms)
      });
      items.push({ date, AC: toPublicInventory(ac), NON_AC: toPublicInventory(nonAc) });
    }
    res.json({ dates: items });
  } catch (err) {
    const response = getBookingErrorResponse(err, 'Date-wise room rates could not be read from the database. Please try again shortly.');
    if (response.status >= 500) console.error('Date-rate query failed:', err);
    res.status(response.status).json({ message: response.message });
  }
};
