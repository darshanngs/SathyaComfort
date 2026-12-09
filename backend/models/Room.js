const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema(
  {
    roomType: { type: String, enum: ['AC', 'NON_AC'], required: true, unique: true },
    displayName: { type: String, required: true },
    totalRooms: { type: Number, required: true, min: 0, default: 5 },
    basePrice: { type: Number, required: true, min: 0 },
    baseOccupancy: { type: Number, default: 2 },
    maxOccupancy: { type: Number, default: 4 },
    extraGuestCharge: { type: Number, default: 300 },
    amenities: [{ type: String }],
    images: [{ type: String }],
    description: { type: String, default: '' },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Room', roomSchema);
