import { NextResponse, type NextRequest } from 'next/server';
import { z, type ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import type { User } from '@supabase/supabase-js';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';

export type ApiOk<T> = { data: T; error: null; requestId: string };
export type ApiErr = {
  data: null;
  error: { code: string; message: string; details?: unknown };
  requestId: string;
};
export type ApiResponse<T> = ApiOk<T> | ApiErr;

interface HandlerContext<P> {
  request: NextRequest;
  params: P;
  user: User | null;
  requestId: string;
}

interface RouteOptions<P> {
  // true  → 401 if no session
  // 'optional' → fetch user if available, never 401
  // false/undef → don't touch the auth layer
  auth?: boolean | 'optional';
  rateLimit?: { rpm: number; burst?: number; key?: string } | false;
  paramsSchema?: z.ZodType<P>;
}

function rid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function ok<T>(data: T, requestId: string, init: ResponseInit = {}) {
  return NextResponse.json<ApiOk<T>>({ data, error: null, requestId }, init);
}

export function fail(
  code: string,
  message: string,
  status: number,
  requestId: string,
  details?: unknown
) {
  return NextResponse.json<ApiErr>(
    { data: null, error: { code, message, details }, requestId },
    { status }
  );
}

export function clientIp(request: NextRequest): string {
  // Prefer x-real-ip: it's a single value set by the trusted proxy/edge and
  // is harder to spoof than the leftmost x-forwarded-for entry, which the
  // client controls. This still assumes the app sits behind a proxy that
  // overwrites these headers; a direct-to-Node deployment can be spoofed.
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]!.trim();
  return 'unknown';
}

export class HttpError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

export function unauthorized(message = 'Unauthorized'): never {
  throw new HttpError('unauthorized', message, 401);
}

export function forbidden(message = 'Forbidden'): never {
  throw new HttpError('forbidden', message, 403);
}

export function notFound(message = 'Not found'): never {
  throw new HttpError('not_found', message, 404);
}

export function badRequest(message: string, details?: unknown): never {
  throw new HttpError('bad_request', message, 400, details);
}

export function serverError(message: string, details?: unknown): never {
  throw new HttpError('server_error', message, 500, details);
}

export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(
      'validation_error',
      parsed.error.issues[0]?.message ?? 'Invalid input',
      422,
      parsed.error.issues
    );
  }
  return parsed.data;
}

function handlePrismaError(error: Prisma.PrismaClientKnownRequestError): HttpError {
  switch (error.code) {
    case 'P2002':
      return new HttpError('conflict', 'Resource already exists', 409, { target: error.meta?.target });
    case 'P2025':
      return new HttpError('not_found', 'Resource not found', 404);
    case 'P2003':
      return new HttpError('bad_request', 'Foreign key constraint failed', 400);
    default:
      return new HttpError('database_error', 'Database error', 500, { code: error.code });
  }
}

export function defineRoute<T, P = Record<string, string>>(
  handler: (ctx: HandlerContext<P>) => Promise<T>,
  options: RouteOptions<P> = {}
) {
  return async function route(
    request: NextRequest,
    routeContext?: { params?: Promise<P> }
  ): Promise<NextResponse> {
    const requestId = rid();
    const env = getEnv();

    if (options.rateLimit !== false) {
      const rl = options.rateLimit ?? { rpm: env.RATE_LIMIT_RPM };
      const pathname = new URL(request.url).pathname;
      const key = `${request.method}:${rl.key ?? pathname}:${clientIp(request)}`;
      const result = rateLimit(key, rl);
      if (!result.allowed) {
        logger.warn('rate_limited', { requestId, key, resetMs: result.resetMs });
        return NextResponse.json<ApiErr>(
          {
            data: null,
            error: { code: 'rate_limited', message: 'Too many requests' },
            requestId,
          },
          {
            status: 429,
            headers: {
              'Retry-After': Math.ceil(result.resetMs / 1000).toString(),
              'X-RateLimit-Remaining': '0',
            },
          }
        );
      }
    }

    let params = ((await routeContext?.params) ?? ({} as P)) as P;
    if (options.paramsSchema) {
      const parsed = options.paramsSchema.safeParse(params);
      if (!parsed.success) {
        return fail('bad_request', 'Invalid route parameters', 400, requestId, parsed.error.issues);
      }
      params = parsed.data;
    }

    let user: User | null = null;
    if (options.auth) {
      const supabase = await createServerSupabaseClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user && options.auth !== 'optional') {
        return fail('unauthorized', 'Unauthorized', 401, requestId);
      }
      user = data.user;
    }

    try {
      const result = await handler({ request, params, user, requestId });
      return ok(result, requestId);
    } catch (error) {
      if (error instanceof HttpError) {
        logger.warn('http_error', { requestId, code: error.code, status: error.status });
        return fail(error.code, error.message, error.status, requestId, error.details);
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        const httpErr = handlePrismaError(error);
        logger.warn('prisma_error', { requestId, code: error.code });
        return fail(httpErr.code, httpErr.message, httpErr.status, requestId, httpErr.details);
      }
      if (error instanceof z.ZodError) {
        const zerr = error as ZodError;
        logger.warn('zod_error', { requestId, issues: zerr.issues });
        return fail('validation_error', zerr.issues[0]?.message ?? 'Invalid input', 422, requestId, zerr.issues);
      }
      const message = error instanceof Error ? error.message : 'Unknown error';
      logger.error('unhandled_error', { requestId, message });
      return fail('internal_error', 'Internal server error', 500, requestId);
    }
  };
}

export const uuidSchema = z.string().uuid();
