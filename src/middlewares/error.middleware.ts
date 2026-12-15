import type { ErrorRequestHandler } from 'express';

export const globalErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json(process.env.NODE_ENV === 'development'
    ? { error: 'Internal Server Error', message: err.message, stack: err.stack }
    : { error: 'Internal Server Error' });
};
