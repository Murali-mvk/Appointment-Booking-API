const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Slot = require('../models/Slot');

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.isOperational = true;
  return error;
}

function populateSlotProvider(query) {
  return query.populate({
    path: 'slot',
    populate: {
      path: 'provider',
      select: 'name email'
    }
  });
}

async function bookAppointment(req, res, next) {
  let session;
  let bookingId;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const slot = await Slot.findById(req.body.slotId).session(session);

      if (!slot) {
        throw createHttpError(404, 'Appointment slot not found.');
      }

      const now = new Date();
      if (slot.startTime <= now) {
        throw createHttpError(409, 'This appointment slot is in the past.');
      }

      if (!slot.isAvailable) {
        throw createHttpError(409, 'This appointment slot is already booked.');
      }

      const reservedSlot = await Slot.findOneAndUpdate(
        {
          _id: slot._id,
          isAvailable: true,
          startTime: { $gt: now }
        },
        { $set: { isAvailable: false } },
        { new: true, runValidators: true, session }
      );

      if (!reservedSlot) {
        throw createHttpError(409, 'This appointment slot is no longer available.');
      }

      const [booking] = await Booking.create(
        [{ user: req.user._id, slot: reservedSlot._id }],
        { session }
      );
      bookingId = booking._id;
    });

    const booking = await populateSlotProvider(
      Booking.findById(bookingId)
    ).lean();

    return res.status(201).json({
      message: 'Appointment booked successfully.',
      booking
    });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

async function cancelAppointment(req, res, next) {
  let session;
  let bookingId;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const booking = await Booking.findById(req.params.bookingId).session(session);

      if (!booking) {
        throw createHttpError(404, 'Booking not found.');
      }

      if (booking.user.toString() !== req.user._id.toString()) {
        throw createHttpError(403, 'You can only cancel your own bookings.');
      }

      if (booking.status !== 'booked') {
        throw createHttpError(409, 'This booking has already been cancelled.');
      }

      const cancelledBooking = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          user: req.user._id,
          status: 'booked'
        },
        {
          $set: {
            status: 'cancelled',
            cancelledAt: new Date()
          }
        },
        { new: true, runValidators: true, session }
      );

      if (!cancelledBooking) {
        throw createHttpError(409, 'This booking is no longer active.');
      }

      const slotUpdate = await Slot.updateOne(
        { _id: booking.slot },
        { $set: { isAvailable: true } },
        { session }
      );

      if (slotUpdate.matchedCount !== 1) {
        throw createHttpError(500, 'The slot for this booking could not be found.');
      }

      bookingId = cancelledBooking._id;
    });

    const booking = await populateSlotProvider(
      Booking.findById(bookingId)
    ).lean();

    return res.status(200).json({
      message: 'Appointment cancelled successfully.',
      booking
    });
  } catch (error) {
    return next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

async function getMyBookings(req, res, next) {
  try {
    const bookings = await populateSlotProvider(
      Booking.find({ user: req.user._id }).sort({ bookedAt: -1 })
    ).lean();

    return res.status(200).json({
      count: bookings.length,
      bookings
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  bookAppointment,
  cancelAppointment,
  getMyBookings
};
