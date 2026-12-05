const jwt = require('jsonwebtoken');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    const error = new Error('JWT_SECRET must be set to at least 32 characters.');
    error.code = 'JWT_CONFIGURATION_ERROR';
    throw error;
  }

  return secret;
}

function createAccessToken(userId, secret = getJwtSecret()) {
  return jwt.sign({ sub: userId.toString() }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1h'
  });
}

module.exports = { createAccessToken, getJwtSecret };
