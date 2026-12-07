import { AppError } from '../utils/errors.js';

// Database constraint violations that can still happen when two requests race.
const CONSTRAINTS = {
  edges_pair_key: ['INVALID_STATE', 'These two locations are already connected.'],
  locations_owner_name_key: ['INVALID_STATE', 'A location with this name already exists.'],
  profiles_email_key: ['EMAIL_EXISTS', 'An account with this email already exists.'],
  one_active_assignment: ['INVALID_STATE', 'This order already has a collector.'],
};

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong on the server.';

  if (error instanceof AppError) {
    ({ status, code, message } = error);
  } else if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    [status, code, message] = [error.status ?? 400, 'VALIDATION_ERROR', 'The request body is not valid JSON or is too large.'];
  } else if (CONSTRAINTS[error.constraint]) {
    [code, message] = CONSTRAINTS[error.constraint];
    status = 409;
  } else {
    // internal details go to the server log only
    console.error(`${req.method} ${req.originalUrl}`, error);
  }

  res.status(status).json({ error: { code, message } });
}
