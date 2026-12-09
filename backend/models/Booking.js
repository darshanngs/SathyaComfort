const mongoose = require('mongoose');

const nightlyBreakdownSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    ratePerRoom: { type: Number, required: true },
    rooms: { type: Number, required: true },
    extraGuestCharge: { type: Number, default: 0 },
    nightTotal: { type: Number, required: true }
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingId: { type: String, required: true, unique: true, index: true },
    // Client supplied retry token: lets a timed-out request be safely replayed.
    idempotencyKey: { type: String, unique: true, sparse: true, index: true },
    guestName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    city: { type: String, trim: true, default: '' },
    specialRequests: { type: String, trim: true, default: '' },
    roomType: { type: String, enum: ['AC', 'NON_AC'], required: true },
    numberOfRooms: { type: Number, required: true, min: 1 },
    guests: { type: Number, required: true, min: 1, default: 2 },
    checkIn: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    checkOut: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    nights: { type: Number, required: true, min: 1 },
    reservedDates: [{ type: String }],
    nightlyBreakdown: [nightlyBreakdownSchema],
    subTotal: { type: Number, required: true },
    gstRate: { type: Number, default: 5 },
    gstAmount: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    adults: { type: Number, min: 1 },
    children: { type: Number, min: 0 },
    childAges: [{ type: Number, min: 0, max: 17 }],
    bookingStatus: {
      type: String,
      enum: [
        'PENDING',
        'PENDING_CONFIRMATION',
        'CONFIRMED',
        'REJECTED',
        'CANCELLED',
        'COMPLETED'
      ],
      default: 'PENDING'
    },
    holdExpiresAt: { type: Date, default: null },
    inventoryReleased: { type: Boolean, default: false },
    confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    confirmedAt: { type: Date, default: null },
    confirmationPdfStatus: { type: String, enum: ['NOT_GENERATED', 'GENERATED', 'FAILED'], default: 'NOT_GENERATED' },
    confirmationPdfGeneratedAt: { type: Date, default: null },
    confirmationPdfError: { type: String, default: '' },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
  },
  { timestamps: true }
);

bookingSchema.index({ checkIn: 1, checkOut: 1, bookingStatus: 1 });
bookingSchema.index({ holdExpiresAt: 1, bookingStatus: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
