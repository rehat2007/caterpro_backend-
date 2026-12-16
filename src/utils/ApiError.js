/**
 * Application error with an HTTP status code.
 * Thrown from controllers/services and converted to a JSON response
 * by the central error handler.
 */
export class ApiError extends Error {
  constructor(statusCode, message, { code, errors } = {}) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(message = "Bad request", options) {
    return new ApiError(400, message, options);
  }

  static unauthorized(message = "You must be signed in to continue", options) {
    return new ApiError(401, message, { code: "UNAUTHORIZED", ...options });
  }

  static forbidden(message = "You do not have permission to perform this action", options) {
    return new ApiError(403, message, { code: "FORBIDDEN", ...options });
  }

  static notFound(message = "Resource not found", options) {
    return new ApiError(404, message, { code: "NOT_FOUND", ...options });
  }

  static conflict(message = "Resource already exists", options) {
    return new ApiError(409, message, { code: "CONFLICT", ...options });
  }

  static tooMany(message = "Too many requests. Please try again later.", options) {
    return new ApiError(429, message, { code: "RATE_LIMITED", ...options });
  }
}
