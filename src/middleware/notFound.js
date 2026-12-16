import { ApiError } from "../utils/ApiError.js";
import { ERROR_CODES } from "../utils/codes.js";

/** 404 for any unmatched route — forwarded to the central error handler. */
export function notFound(req, _res, next) {
  next(
    new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, {
      code: ERROR_CODES.ROUTE_NOT_FOUND,
    })
  );
}
