/**
 * =========================================================
 * server/lib/asyncHandler.js
 * Express 4 does not catch errors thrown inside async functions,
 * so every async route is wrapped with wrap() and errors reach
 * the error handler in index.js.
 * =========================================================
 */
export const wrap = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
