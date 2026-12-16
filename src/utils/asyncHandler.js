/**
 * Wraps async route handlers so rejected promises reach the error handler.
 * (Express 5 forwards rejections automatically; this keeps intent explicit.)
 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
