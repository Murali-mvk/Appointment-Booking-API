function errorMiddleware(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = 500;
  let message = 'Internal server error.';
  let validationErrors;

  if (error.code === 11000) {
    statusCode = 409;
    message = 'A record with the provided unique value already exists.';
  } else if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed.';
    validationErrors = Object.keys(error.errors || {}).map((field) => ({
      field,
      message: 'is invalid.'
    }));
  } else if (error.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid MongoDB identifier or value.';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body must contain valid JSON.';
  } else if (
    error.isOperational === true &&
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  ) {
    statusCode = error.statusCode;
    message = error.message;
  }

  if (statusCode === 500) {
    console.error(`Unhandled API error (${error.name || 'Error'}).`);
  }

  const response = { message };
  if (validationErrors) {
    response.errors = validationErrors;
  }

  return res.status(statusCode).json(response);
}

module.exports = errorMiddleware;
