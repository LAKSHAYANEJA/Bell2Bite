import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import type { ErrorCode } from '@bell2bite/contracts';
import { ZodError } from 'zod';

export interface ErrorDetail {
  field?: string;
  issue: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details: ErrorDetail[];

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details: ErrorDetail[] = []
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function validationError(message: string, details: ErrorDetail[] = []): AppError {
  return new AppError(400, 'VALIDATION_ERROR', message, details);
}

export function unauthenticatedError(message = 'Missing or invalid Bearer token.'): AppError {
  return new AppError(401, 'UNAUTHENTICATED', message);
}

export function forbiddenError(message = 'You do not have permission to perform this action.'): AppError {
  return new AppError(403, 'FORBIDDEN', message);
}

export function notFoundError(message = 'Requested resource was not found.'): AppError {
  return new AppError(404, 'NOT_FOUND', message);
}

export function conflictError(message: string, details: ErrorDetail[] = []): AppError {
  return new AppError(409, 'CONFLICT', message, details);
}

export function formatErrorBody(
  code: ErrorCode,
  message: string,
  requestId: string,
  details: ErrorDetail[] = []
) {
  return {
    error: {
      code,
      message,
      request_id: requestId,
      details,
    },
  };
}

export function handleFastifyError(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply
) {
  const requestId = String(request.id);

  if (error instanceof AppError) {
    return reply
      .status(error.statusCode)
      .send(formatErrorBody(error.code, error.message, requestId, error.details));
  }

  if (error instanceof ZodError) {
    const details: ErrorDetail[] = error.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      issue: issue.message,
    }));
    return reply
      .status(400)
      .send(formatErrorBody('VALIDATION_ERROR', 'Request validation failed.', requestId, details));
  }

  const fastifyErr = error as FastifyError & { code?: string };

  if (fastifyErr.statusCode === 429) {
    return reply
      .status(429)
      .send(formatErrorBody('RATE_LIMITED', 'Rate limit exceeded. Please retry later.', requestId));
  }

  if (fastifyErr.validation || fastifyErr.statusCode === 400) {
    return reply
      .status(400)
      .send(formatErrorBody('VALIDATION_ERROR', fastifyErr.message || 'Invalid request.', requestId));
  }

  // PostgreSQL error codes (if surfaced unexpectedly)
  if (fastifyErr.code === '23505') {
    return reply
      .status(409)
      .send(formatErrorBody('CONFLICT', 'Resource state conflict (duplicate).', requestId));
  }
  if (fastifyErr.code === '23514') {
    return reply
      .status(409)
      .send(formatErrorBody('CONFLICT', 'Operation violates domain capacity or constraint.', requestId));
  }

  request.log.error({ err: error, request_id: requestId }, 'Unhandled Core API error');
  return reply
    .status(500)
    .send(formatErrorBody('INTERNAL_ERROR', 'An unexpected internal error occurred.', requestId));
}
