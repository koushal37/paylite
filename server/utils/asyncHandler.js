// Express 4 doesn't catch errors thrown in async functions.
// This wrapper forwards them to the error-handling middleware via next(err).
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
