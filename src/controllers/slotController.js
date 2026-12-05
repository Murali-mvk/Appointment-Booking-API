
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

// Provider creates an appointment slot
async function createSlot(req, res, next) {
  try {
    const { startTime, endTime } = req.body;

    if (!startTime || !endTime) {
      return res.status(400).json({
        message: 'Start time and end time are required.'
      });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime())
    ) {
      return res.status(400).json({
        message: 'Please provide valid date and time values.'
      });
    }

    if (start <= new Date() || end <= start) {
      return res.status(400).json({
        message: 'Start time must be in the future and end time must be after start time.'
      });
    }

    const slot = await Slot.create({
      provider: req.user._id,
      startTime: start,
      endTime: end
    });

    return res.status(201).json({
      message: 'Appointment slot created successfully.',
      slot
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: 'This appointment slot already exists.'
      });
    }

    return next(error);
  }
}

// Anyone can view available appointment slots
async function getAvailableSlots(req, res, next) {
  try {
    const filter = {
      isAvailable: true,
      startTime: { $gt: new Date() }
    };

    if (req.query.providerId) {
      if (!mongoose.isValidObjectId(req.query.providerId)) {
        return res.status(400).json({
          message: 'Invalid provider ID.'
        });
      }

      filter.provider = req.query.providerId;
    }

    const slots = await Slot.find(filter)
      .populate('provider', 'name email')
      .sort({ startTime: 1 });

    return res.status(200).json({
      count: slots.length,
      slots
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createSlot,
  getAvailableSlots
};
