
const Joi = require('joi');

const bookingSchema = Joi.object({
  slotId: Joi.string()
    .hex()
    .length(24)
    .required()
    .messages({
      'string.hex': 'Slot ID must be a valid MongoDB ID.',
      'string.length': 'Slot ID must contain 24 characters.',
      'any.required': 'Slot ID is required.'
    })
});

const bookingIdSchema = Joi.object({
  bookingId: Joi.string()
    .hex()
    .length(24)
    .required()
    .messages({
      'string.hex': 'Booking ID must be a valid MongoDB ID.',
      'string.length': 'Booking ID must contain 24 characters.',
      'any.required': 'Booking ID is required.'
    })
});

function respondWithValidationError(res, error) {
  return res.status(400).json({
    message: 'Validation failed.',
    errors: error.details.map((detail) => detail.message)
  });
}

function validateBooking(req, res, next) {
  const { error, value } = bookingSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true
  });

  if (error) {
    return respondWithValidationError(res, error);
  }

  req.body = value;
  return next();
}

function validateBookingId(req, res, next) {
  const { error } = bookingIdSchema.validate(req.params, {
    abortEarly: false
  });

  if (error) {
    return respondWithValidationError(res, error);
  }

  return next();
}

module.exports = {
  validateBooking,
  validateBookingId
};
