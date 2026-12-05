const express = require('express');
const bookingController = require('../controllers/bookingController');
const authenticateToken = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const {
  validateBooking,
  validateBookingId
} = require('../validators/bookingValidator');

const router = express.Router();

router.post(
  '/',
  authenticateToken,
  authorizeRoles('user'),
  validateBooking,
  bookingController.bookAppointment
);
router.get(
  '/my',
  authenticateToken,
  authorizeRoles('user'),
  bookingController.getMyBookings
);
router.patch(
  '/:bookingId/cancel',
  authenticateToken,
  authorizeRoles('user'),
  validateBookingId,
  bookingController.cancelAppointment
);

module.exports = router;
