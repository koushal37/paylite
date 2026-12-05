const { AppError, NotFoundError } = require('../utils/AppError');

// For any route that doesn't exist.
const notFound = (req, res, next) => next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));

// Central error handler. Express knows it's an error handler because it has 4 arguments.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON' } });
  }
  // Unexpected bug: log it for us, but don't leak internal details to the client.
  console.error(err);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
};

module.exports = { notFound, errorHandler };
