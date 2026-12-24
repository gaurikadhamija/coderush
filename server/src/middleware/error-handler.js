const HttpError = require('../utils/http-error');

function notFound(req, _res, next) {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.status = 404; next(err);
}
function errorHandler(err, _req, res, _next) {
  if (err.code === 'ER_DUP_ENTRY' || err.code === '23505') return res.status(409).json({ error: 'A record with this unique value already exists.' });
  if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === '23503') return res.status(400).json({ error: 'Referenced record does not exist.' });
  if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || err.code === '23514') return res.status(400).json({ error: 'The supplied value violates a data constraint.' });
  const status = Number(err.status) || 500;
  if (status >= 500 && !(err instanceof HttpError)) console.error(err);
  const exposeMessage = status < 500 || err instanceof HttpError;
  res.status(status).json({
    error: exposeMessage ? err.message : 'An unexpected server error occurred.',
    ...(err.details ? { details: err.details } : {})
  });
}
module.exports = { notFound, errorHandler };
