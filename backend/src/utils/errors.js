// Errors become { "error": { "code", "message" } } responses.
export class AppError extends Error {
  constructor(code, status = 400, message = code) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
  }
}

export const notFound = (what = 'Record') => new AppError('NOT_FOUND', 404, `${what} was not found.`);
export const forbidden = (message = 'You do not have permission to do that.') => new AppError('FORBIDDEN', 403, message);
export const invalidState = (message) => new AppError('INVALID_STATE', 409, message);
export const notEligible = (message) => new AppError('NOT_ELIGIBLE', 409, message);
export const notConnected = (message) => new AppError('NOT_CONNECTED', 409, message);
export const invalid = (message) => new AppError('VALIDATION_ERROR', 400, message);
