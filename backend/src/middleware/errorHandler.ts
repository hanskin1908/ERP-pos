import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

import logger from '../config/logger';

interface HttpError extends Error {
  status?: number;
}

export const errorHandler = (
  err: HttpError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (res.headersSent) {
    return;
  }

  let status = err.status ?? 500;
  let message = err.message ?? 'Unexpected error';
  let details: Record<string, unknown> | undefined;

  if (err instanceof ZodError) {
    status = 400;
    message = 'Validation error';
    details = err.flatten() as unknown as Record<string, unknown>;
  }

  logger.error({ err }, 'Request failed');

  const response: Record<string, unknown> = { message };
  if (details) {
    response.details = details;
  }

  res.status(status).json(response);
};
