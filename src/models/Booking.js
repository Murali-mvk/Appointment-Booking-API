const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    slot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Slot',
      required: true
    },
    status: {
      type: String,
      enum: ['booked', 'cancelled'],
      default: 'booked',
      required: true
    },
    bookedAt: {
      type: Date,
      default: Date.now,
      required: true
    },
    cancelledAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

bookingSchema.index(
  { slot: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'booked' }
  }
);
bookingSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
