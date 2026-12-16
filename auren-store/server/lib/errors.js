/**
 * =========================================================
 * server/lib/errors.js
 * خطأ بيكمل للفرونت إند مع كود الحالة الصحيح.
 * Throw one of these anywhere and the error handler in index.js
 * turns it into { "message": "..." } with the right status code.
 * =========================================================
 */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(422, message);
export const notFound = (message) => new HttpError(404, message);
export const unauthorized = (message = "Unauthorized") => new HttpError(401, message);
export const forbidden = (message = "Forbidden") => new HttpError(403, message);
