const Room = require('../models/Room');
const DailyInventory = require('../models/DailyInventory');
const HotelSettings = require('../models/HotelSettings');
const { addCalendarDays, stayDatePairError, pastCheckInError } = require('../utils/stayDates');

function enumerateStayNights(checkIn, checkOut) {
  const dateError = stayDatePairError(checkIn, checkOut);
  if (dateError) throw new Error(dateError);
  const dates = [];
  for (let date = checkIn; date < checkOut; date = addCalendarDays(date, 1)) {
    dates.push(date);
    if (dates.length > 60) break;
  }
  if (dates.length > 60) {
    throw new Error('Maximum stay duration is 60 nights.');
  }
  return dates;
}

async function ensureDailyInventory(date, roomType, session = null) {
  const room = await Room.findOne({ roomType }).session(session);
  if (!room) throw new Error(`Invalid roomType: ${roomType}`);
  const options = { upsert: true, new: true, setDefaultsOnInsert: true };
  if (session) options.session = session;
  // Availability may be refreshed by both SSE and polling at the same time.
  // A read followed by create races against the unique date/type index; this
  // atomic upsert lets concurrent callers converge on the same inventory row.
  return DailyInventory.findOneAndUpdate(
    { date, roomType },
    {
      $setOnInsert: {
        date,
        roomType,
        totalRooms: room.totalRooms,
        bookedRooms: 0,
        blockedRooms: 0,
        availableRooms: room.totalRooms,
        rate: room.basePrice
      }
    },
    options
  );
}

async function quoteStay({ checkIn, checkOut, roomType, numberOfRooms, guests, adults, childAges = [], session = null }) {
  if (!Number.isInteger(Number(numberOfRooms)) || Number(numberOfRooms) < 1 || Number(numberOfRooms) > 10) {
    throw new Error('Please select between 1 and 10 rooms.');
  }
  const nights = enumerateStayNights(checkIn, checkOut);
  const pastDateError = pastCheckInError(checkIn);
  if (pastDateError) throw new Error(pastDateError);
  const roomQuery = Room.findOne({ roomType, active: true });
  const room = session ? await roomQuery.session(session) : await roomQuery;
  if (!room) throw new Error('Selected room category is unavailable.');
  const settingsQuery = HotelSettings.findOne({ singletonKey: 'PRIMARY' });
  const settings = (session ? await settingsQuery.session(session) : await settingsQuery) || {
    gstPercent: 5
  };

  const includedGuests = room.baseOccupancy * numberOfRooms;
  const adultCount = Number.isFinite(Number(adults)) ? Number(adults) : Number(guests || includedGuests);
  const childCount = Array.isArray(childAges) ? childAges.length : 0;
  if (adultCount < 1 || adultCount + childCount > room.maxOccupancy * numberOfRooms) {
    throw new Error(`This room category allows a maximum of ${room.maxOccupancy} guests per room.`);
  }
  const chargeableChildren = Array.isArray(childAges) ? childAges.filter((age) => Number(age) >= 7).length : 0;
  const extraGuests = Math.max(0, adultCount + chargeableChildren - includedGuests);
  const nightlyBreakdown = [];
  let minAvailable = Infinity;
  let subTotal = 0;

  for (const date of nights) {
    const inv = await ensureDailyInventory(date, roomType, session);
    const availableRooms = Math.max(0, inv.totalRooms - inv.bookedRooms - inv.blockedRooms);
    minAvailable = Math.min(minAvailable, availableRooms);
    const roomNightCost = inv.rate * numberOfRooms;
    const extraGuestCost = extraGuests * room.extraGuestCharge;
    const nightTotal = roomNightCost + extraGuestCost;
    subTotal += nightTotal;
    nightlyBreakdown.push({
      date,
      ratePerRoom: inv.rate,
      rooms: numberOfRooms,
      extraGuestCharge: extraGuestCost,
      nightTotal
    });
  }

  const gstAmount = Math.round((subTotal * settings.gstPercent) / 100);
  const totalAmount = subTotal + gstAmount;

  return {
    available: minAvailable >= numberOfRooms,
    minAvailable: minAvailable === Infinity ? 0 : minAvailable,
    nights: nights.length,
    reservedDates: nights,
    nightlyBreakdown,
    subTotal,
    gstRate: settings.gstPercent,
    gstAmount,
    totalAmount
  };
}

async function reserveInventoryAtomic({ dates, roomType, numberOfRooms, session }) {
  for (const date of dates) {
    await ensureDailyInventory(date, roomType, session);
    const updated = await DailyInventory.findOneAndUpdate(
      {
        date,
        roomType,
        $expr: {
          $gte: [{ $subtract: ['$totalRooms', { $add: ['$bookedRooms', '$blockedRooms'] }] }, numberOfRooms]
        }
      },
      {
        $inc: { bookedRooms: numberOfRooms, availableRooms: -numberOfRooms }
      },
      { new: true, session }
    );
    if (!updated) {
      throw new Error(`Sold out or insufficient ${roomType} rooms on ${date}.`);
    }
  }
}

async function releaseInventoryAtomic({ dates, roomType, numberOfRooms, session }) {
  for (const date of dates) {
    const updated = await DailyInventory.findOneAndUpdate(
      { date, roomType, bookedRooms: { $gte: numberOfRooms } },
      { $inc: { bookedRooms: -numberOfRooms, availableRooms: numberOfRooms } },
      { new: true, session }
    );
    if (!updated) throw new Error(`Could not safely release ${roomType} inventory for ${date}.`);
  }
}

module.exports = {
  enumerateStayNights,
  ensureDailyInventory,
  quoteStay,
  reserveInventoryAtomic,
  releaseInventoryAtomic
};
