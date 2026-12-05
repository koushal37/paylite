// Custom error classes.
// OOP: every error INHERITS from AppError, so the error middleware can treat
// all of them the same way (polymorphism) and just read .statusCode and .code.

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
  }
}

class ValidationError extends AppError {
  constructor(message) { super(message, 400, 'VALIDATION_ERROR'); }
}

class AuthError extends AppError {
  constructor(message = 'Not authenticated') { super(message, 401, 'UNAUTHORIZED'); }
}

class NotFoundError extends AppError {
  constructor(message = 'Not found') { super(message, 404, 'NOT_FOUND'); }
}

class ConflictError extends AppError {
  constructor(message) { super(message, 409, 'CONFLICT'); }
}

class InsufficientFundsError extends AppError {
  constructor() { super('Insufficient balance', 422, 'INSUFFICIENT_FUNDS'); }
}

module.exports = {
  AppError, ValidationError, AuthError, NotFoundError, ConflictError, InsufficientFundsError,
};
