import { NextResponse, type NextRequest } from 'next/server';
import { z, type ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { getSessionUser, type SessionUser } from '@/lib/supabase/server';
import { getEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';

export type ApiOk<T> = { data: T; error: null; request_id: string };
export type ApiErr = {
  data: null;
  error: { code: string; message: string; details?: unknown };
  request_id: string;
};
export type ApiResponse<T> = ApiOk<T> | ApiErr;

interface HandlerContext<P> {
  request: NextRequest;
  params: P;
  user: SessionUser | null;
  requestId: string;
}

interface RouteOptions<P> {
  // true  → 401 if no session
  // 'optional' → fetch user if available, never 401
  // false/undef → don't touch the auth layer
  auth?: boolean | 'optional';
  rateLimit?: { rpm: number; burst?: number; key?: string } | false;
  rateLimitKey?: string;
  paramsSchema?: z.ZodType<P>;
}

function rid(): string {
  return crypto.randomUUID();
}

function ok<T>(data: T, requestId: string, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Cache-Control', 'no-store');
  return NextResponse.json<ApiOk<T>>(
    { data, error: null, request_id: requestId },
    { ...init, headers }
  );
}

export function fail(
  code: string,
  message: string,
  status: number,
  requestId: string,
  details?: unknown
) {
  return NextResponse.json<ApiErr>(
    { data: null, error: { code, message, details }, request_id: requestId },
    { status, headers: { 'Cache-Control': 'no-store' } }
  );
}

/** Read a bounded JSON request body. Call this instead of request.json() on mutations. */
export async function readJson(request: NextRequest, maxBytes = 16 * 1024) {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new HttpError('unsupported_media_type', 'Content-Type must be application/json', 415);
  }

  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new HttpError('payload_too_large', 'Request body is too large', 413);
  }
  if (!request.body) throw new HttpError('bad_request', 'Request body is required', 400);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new HttpError('payload_too_large', 'Request body is too large', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new HttpError('bad_request', 'Request body must contain valid JSON', 400);
  }
}

function safeIssues(error: z.ZodError) {
  return error.issues.map(({ path, code, message }) => ({ path, code, message }));
}

export function clientIp(request: NextRequest): string {
  // Prefer x-real-ip: it's a single value set by the trusted proxy/edge and
  // is harder to spoof than the leftmost x-forwarded-for entry, which the
  // client controls. This still assumes the app sits behind a proxy that
  // overwrites these headers; a direct-to-Node deployment can be spoofed.
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim().length <= 64 && !realIp.includes(',')) return realIp.trim();
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',').at(-1)?.trim().slice(0, 64) || 'unknown';
  return 'unknown';
}

export class HttpError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
    /** For 429: how long until the caller may retry. */
    public readonly retryAfterMs?: number
  ) {
    super(message);
  }
}

/** Retry-After value: whole seconds, at least 1. */
export const retryAfterSeconds = (ms: number) => String(Math.max(1, Math.ceil(ms / 1000)));

export function tooManyRequests(resetMs: number, message = 'Too many requests'): never {
  throw new HttpError('rate_limited', message, 429, undefined, resetMs);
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

export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(
      'validation_error',
      parsed.error.issues[0]?.message ?? 'Invalid input',
      422,
      safeIssues(parsed.error)
    );
  }
  return parsed.data;
}

function handlePrismaError(error: Prisma.PrismaClientKnownRequestError): HttpError {
  switch (error.code) {
    case 'P2002':
      return new HttpError('conflict', 'Resource already exists', 409);
    case 'P2025':
      return new HttpError('not_found', 'Resource not found', 404);
    case 'P2003':
      return new HttpError('bad_request', 'Foreign key constraint failed', 400);
    default:
      return new HttpError('database_error', 'Database error', 500);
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
    try {
      const env = getEnv();
      if (options.rateLimit !== false) {
        const rl = options.rateLimit ?? { rpm: env.RATE_LIMIT_RPM };
        // Next routes have a fixed path template. Normalize dynamic identifiers
        // so callers cannot evade limits by cycling through arbitrary IDs.
        const path = options.rateLimitKey ?? rl.key ?? new URL(request.url).pathname
          .replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, ':id')
          .replace(/\b(?:T30|SLZ)-(?:\d{6}-[A-Z0-9]{5}|[A-Z0-9]{4}-\d{4})\b/gi, ':memberId');
        const key = `${request.method}:${path}:${clientIp(request)}`;
        const result = rateLimit(key, rl);
        if (!result.allowed) {
          logger.warn('rate_limited', { requestId, method: request.method, path, resetMs: result.resetMs });
          return NextResponse.json<ApiErr>(
            { data: null, error: { code: 'rate_limited', message: 'Too many requests' }, request_id: requestId },
            {
              status: 429,
              headers: {
                'Cache-Control': 'no-store',
                'Retry-After': retryAfterSeconds(result.resetMs),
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
          return fail('bad_request', 'Invalid route parameters', 400, requestId, safeIssues(parsed.error));
        }
        params = parsed.data;
      }

      let user: SessionUser | null = null;
      if (options.auth) {
        user = await getSessionUser();
        if (!user && options.auth !== 'optional') {
          return fail('unauthorized', 'Unauthorized', 401, requestId);
        }
      }

      // Cookie authenticated writes must originate from the configured app.
      // JSON-only bodies prevent simple cross-origin form submissions as well.
      if (user && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
        const origin = request.headers.get('origin');
        const expectedOrigin = new URL(env.NEXT_PUBLIC_APP_URL).origin;
        if (!origin || origin !== expectedOrigin) {
          return fail('forbidden', 'Cross-origin request rejected', 403, requestId);
        }
      }

      const result = await handler({ request, params, user, requestId });
      return ok(result, requestId);
    } catch (error) {
      if (error instanceof HttpError) {
        logger.warn('http_error', { requestId, code: error.code, status: error.status });
        const response = fail(error.code, error.message, error.status, requestId, error.details);
        // Every limit refills at least one request a minute, so 60 s is a safe upper bound.
        if (error.status === 429) response.headers.set('Retry-After', retryAfterSeconds(error.retryAfterMs ?? 60_000));
        return response;
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        const httpErr = handlePrismaError(error);
        logger.warn('prisma_error', { requestId, code: error.code });
        return fail(httpErr.code, httpErr.message, httpErr.status, requestId);
      }
      if (error instanceof z.ZodError) {
        const zerr = error as ZodError;
        logger.warn('zod_error', { requestId, issues: safeIssues(zerr) });
        return fail('validation_error', zerr.issues[0]?.message ?? 'Invalid input', 422, requestId, safeIssues(zerr));
      }
      logger.error('unhandled_error', { requestId, errorName: error instanceof Error ? error.name : 'UnknownError' });
      return fail('internal_error', 'Internal server error', 500, requestId);
    }
  };
}

export const uuidSchema = z.string().uuid();
