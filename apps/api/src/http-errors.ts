import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

export interface SafeParseSchema<T> {
  safeParse(
    data: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: unknown } };
}

export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown): HttpError {
  return new HttpError(400, 'BAD_REQUEST', message, details);
}

export function unauthorized(message = 'Authentication required'): HttpError {
  return new HttpError(401, 'UNAUTHORIZED', message);
}

export function forbidden(message = 'Insufficient permissions'): HttpError {
  return new HttpError(403, 'FORBIDDEN', message);
}

export function notFound(message = 'Resource not found'): HttpError {
  return new HttpError(404, 'NOT_FOUND', message);
}

export function conflict(message: string): HttpError {
  return new HttpError(409, 'CONFLICT', message);
}

export function serviceUnavailable(message: string): HttpError {
  return new HttpError(503, 'SERVICE_UNAVAILABLE', message);
}

export function parseOrThrow<T>(schema: SafeParseSchema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw badRequest('Validation failed', result.error.issues);
  }
  return result.data;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuid(value: string, fieldName = 'id'): string {
  if (!UUID_RE.test(value)) {
    throw badRequest(`Invalid UUID for ${fieldName}`);
  }
  return value;
}

export function handleApiError(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof HttpError) {
    void reply.status(error.statusCode).send({
      error: error.code,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
    return;
  }

  if (error instanceof ZodError) {
    void reply.status(400).send({
      error: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: error.issues,
    });
    return;
  }

  const pgCode = (error as { code?: string }).code;
  if (pgCode === '23505') {
    void reply.status(409).send({
      error: 'CONFLICT',
      message: 'Resource already exists',
    });
    return;
  }
  if (pgCode === '23503') {
    void reply.status(400).send({
      error: 'FOREIGN_KEY_VIOLATION',
      message: 'Referenced resource does not exist',
    });
    return;
  }

  request.log.error({ err: error }, 'Unhandled API error');
  const statusCode =
    'statusCode' in error && typeof error.statusCode === 'number' && error.statusCode >= 400
      ? error.statusCode
      : 500;
  void reply.status(statusCode).send({
    error: statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
    message: statusCode === 500 ? 'Internal server error' : error.message,
  });
}
