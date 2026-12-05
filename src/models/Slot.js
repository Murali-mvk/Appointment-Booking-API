const mongoose = require('mongoose');

const slotSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    startTime: {
      type: Date,
      required: true
    },
    endTime: {
      type: Date,
      required: true
    },
    isAvailable: {
      type: Boolean,
      default: true,
      required: true
    }
  },
  { timestamps: true }
);

slotSchema.index(
  { provider: 1, startTime: 1, endTime: 1 },
  { unique: true }
);
slotSchema.index({ startTime: 1, isAvailable: 1 });

module.exports = mongoose.model('Slot', slotSchema);
