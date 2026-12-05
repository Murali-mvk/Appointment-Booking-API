const express = require('express');
const authController = require('../controllers/authController');
const authenticateToken = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

const router = express.Router();

router.post('/register', authController.registerUser);
router.post('/register/provider', authController.registerProvider);
router.post('/login', authController.login);
router.get('/me', authenticateToken, authController.getCurrentUser);
router.get('/provider/me', authenticateToken, authorizeRoles('provider'), authController.getCurrentUser);
router.get('/user/me', authenticateToken, authorizeRoles('user'), authController.getCurrentUser);

module.exports = router;
