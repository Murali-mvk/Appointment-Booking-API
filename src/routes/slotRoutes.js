
const express = require('express');
const slotController = require('../controllers/slotController');
const authenticateToken = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const { validateSlot } = require('../validators/slotValidator');

const router = express.Router();

// Provider-only: create an appointment slot
router.post(
  '/',
  authenticateToken,
  authorizeRoles('provider'),
  validateSlot,
  slotController.createSlot
);

// Public: view available appointment slots
router.get('/', slotController.getAvailableSlots);

module.exports = router;
