const mongoose = require('mongoose');

const guestSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    city: { type: String, trim: true, default: '' },
    totalBookings: { type: Number, default: 1 },
    lastBookingId: { type: String }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Guest', guestSchema);
