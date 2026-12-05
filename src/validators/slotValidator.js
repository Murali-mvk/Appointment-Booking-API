const Joi = require('joi');

const slotSchema = Joi.object({
  startTime: Joi.date()
    .greater('now')
    .required()
    .messages({
      'date.base': 'Start time must be a valid date.',
      'date.greater': 'Start time must be in the future.',
      'any.required': 'Start time is required.'
    }),
  endTime: Joi.date()
    .greater(Joi.ref('startTime'))
    .required()
    .messages({
      'date.base': 'End time must be a valid date.',
      'date.greater': 'End time must be after start time.',
      'any.required': 'End time is required.'
    })
});

function validateSlot(req, res, next) {
  const { error, value } = slotSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true
  });

  if (error) {
    return res.status(400).json({
      message: 'Validation failed.',
      errors: error.details.map((detail) => detail.message)
    });
  }

  req.body = value;
  return next();
}

module.exports = { validateSlot };
