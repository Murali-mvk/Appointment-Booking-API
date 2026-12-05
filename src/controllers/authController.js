const bcrypt = require('bcrypt');
const User = require('../models/User');
const { createAccessToken, getJwtSecret } = require('../config/jwt');

const SALT_ROUNDS = 12;
const MAX_PASSWORD_BYTES = 72;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function checkJwtConfiguration(res) {
  try {
    return getJwtSecret();
  } catch (error) {
    res.status(500).json({ message: error.message });
    return null;
  }
}

async function register(req, res, next, role) {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name || !EMAIL_PATTERN.test(email) || password.length < 8) {
    return res.status(400).json({
      message: 'Provide a name, a valid email, and a password of at least 8 characters.'
    });
  }

  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return res.status(400).json({
      message: 'Password must be no more than 72 bytes when encoded as UTF-8.'
    });
  }

  const secret = checkJwtConfiguration(res);
  if (!secret) return;

  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await User.create({ name, email, passwordHash, role });
    const token = createAccessToken(user._id, secret);

    return res.status(201).json({
      message: `${role === 'provider' ? 'Provider' : 'User'} registered successfully.`,
      token,
      user: publicUser(user)
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
}

async function registerUser(req, res, next) {
  return register(req, res, next, 'user');
}

async function registerProvider(req, res, next) {
  return register(req, res, next, 'provider');
}

async function login(req, res, next) {
  const body = req.body || {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_PATTERN.test(email) || !password) {
    return res.status(400).json({ message: 'Provide a valid email and password.' });
  }

  const secret = checkJwtConfiguration(res);
  if (!secret) return;

  try {
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = createAccessToken(user._id, secret);
    return res.status(200).json({
      message: 'Login successful.',
      token,
      user: publicUser(user)
    });
  } catch (error) {
    return next(error);
  }
}

function getCurrentUser(req, res) {
  return res.status(200).json({ user: publicUser(req.user) });
}

module.exports = { registerUser, registerProvider, login, getCurrentUser };
