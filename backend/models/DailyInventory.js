const mongoose = require('mongoose');

const dailyInventorySchema = new mongoose.Schema(
  {
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    roomType: { type: String, enum: ['AC', 'NON_AC'], required: true },
    // Capacity is configured per date and room type; Room.totalRooms is only a default for new dates.
    totalRooms: { type: Number, required: true, min: 0 },
    bookedRooms: { type: Number, required: true, min: 0, default: 0 },
    blockedRooms: { type: Number, required: true, min: 0, default: 0 },
    availableRooms: { type: Number, required: true, min: 0 },
    rate: { type: Number, required: true, min: 0 }
  },
  { timestamps: true }
);

dailyInventorySchema.index({ date: 1, roomType: 1 }, { unique: true });

dailyInventorySchema.pre('validate', function (next) {
  this.availableRooms = Math.max(0, this.totalRooms - this.bookedRooms - this.blockedRooms);
  next();
});

module.exports = mongoose.model('DailyInventory', dailyInventorySchema);
