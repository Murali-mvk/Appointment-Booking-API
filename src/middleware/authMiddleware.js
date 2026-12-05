const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { getJwtSecret } = require('../config/jwt');

async function authenticateToken(req, res, next) {
  const authorization = req.get('Authorization') || '';
  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({ message: 'A valid Bearer token is required.' });
  }

  let payload;
  try {
    payload = jwt.verify(match[1], getJwtSecret());
  } catch (error) {
    if (error.code === 'JWT_CONFIGURATION_ERROR') {
      return res.status(500).json({ message: error.message });
    }
    return res.status(401).json({ message: 'The token is invalid or has expired.' });
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    !mongoose.isValidObjectId(payload.sub)
  ) {
    return res.status(401).json({ message: 'The token is invalid or has expired.' });
  }

  try {
    const user = await User.findById(payload.sub).select('name email role');
    if (!user) {
      return res.status(401).json({ message: 'The account for this token no longer exists.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = authenticateToken;
