const mongoose = require('mongoose');

const hotelSettingsSchema = new mongoose.Schema(
  {
    singletonKey: { type: String, default: 'PRIMARY', unique: true },
    hotelName: { type: String, default: 'Hotel Sathya Comfort' },
    tagline: { type: String, default: 'Your Comfort, Our Priority' },
    phone: { type: String, default: '7022637171' },
    email: { type: String, default: 'sathyacomfort@gmail.com' },
    address: {
      type: String,
      default: '21/1, Dharmaraja Koil St, Bharati Nagar, Shivaji Nagar, Bengaluru, Karnataka 560051'
    },
    gstPercent: { type: Number, default: 5 },
    checkInTime: { type: String, default: '12:00 PM' },
    checkOutTime: { type: String, default: '11:00 AM' },
    facilities: { type: [String], default: ['AC & Non-AC Rooms', 'Wi-Fi Access', 'Hot Water', 'Parking'] }
  },
  { timestamps: true }
);

module.exports = mongoose.model('HotelSettings', hotelSettingsSchema);
