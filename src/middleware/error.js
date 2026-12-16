import { ZodError } from "zod";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { ERROR_CODES } from "../utils/codes.js";

function zodIssues(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join(".") || "(root)",
    message: issue.message,
  }));
}

/**
 * Central error handler — converts every error into the standard envelope:
 *   { success: false, message, code, errors? }
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let statusCode = 500;
  let message = "Something went wrong on the server. Please try again.";
  let code = ERROR_CODES.INTERNAL_ERROR;
  let errors;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code ?? code;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation failed. Please check the highlighted fields.";
    code = ERROR_CODES.VALIDATION_ERROR;
    errors = zodIssues(err);
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = "Validation failed. Please check the submitted data.";
    code = ERROR_CODES.VALIDATION_ERROR;
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid value for "${err.path}".`;
    code = ERROR_CODES.VALIDATION_ERROR;
  } else if (err?.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyValue ?? err.keyPattern ?? {}).join(", ");
    message = fields ? `A record with this ${fields} already exists.` : "Duplicate record.";
    code = ERROR_CODES.DUPLICATE_KEY;
  } else if (err?.name === "MulterError") {
    statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Image is too large. Maximum allowed size is 5 MB."
        : `Upload error: ${err.message}`;
    code = ERROR_CODES.VALIDATION_ERROR;
  } else if (err?.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Request body contains invalid JSON.";
    code = ERROR_CODES.VALIDATION_ERROR;
  } else if (err?.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large.";
    code = ERROR_CODES.VALIDATION_ERROR;
  }

  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  }

  const body = { success: false, message, code };
  if (errors) body.errors = errors;
  if (!env.isProd && statusCode >= 500 && err?.stack) body.stack = err.stack;

  return res.status(statusCode).json(body);
}
