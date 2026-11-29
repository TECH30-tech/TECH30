import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { allocateMemberId } from '@/lib/member-id';
import { logger } from '@/lib/logger';
import { getEnv } from '@/lib/env';
import { rateLimit } from '@/lib/rate-limit';

// Only allow same-origin relative redirects. Reject absolute URLs and
// protocol-relative / backslash forms that could change the host.
function safeNext(value: string | null): string {
  if (
    value &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/\\')
  ) {
    return value;
  }
  return '/profile';
}

function oauthErrorCode(error: { message: string }): string {
  const m = error.message.toLowerCase();
  if (m.includes('access_denied')) return 'access_denied';
  if (m.includes('provider')) return 'provider_error';
  return 'auth_callback';
}

function redirectTo(origin: string, path: string) {
  const response = NextResponse.redirect(new URL(path, origin));
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = new URL(getEnv().NEXT_PUBLIC_APP_URL).origin;
  const ip = request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
    || 'unknown';
  const limited = rateLimit(`GET:/api/auth/callback:${ip.slice(0, 64)}`, { rpm: 20, burst: 10 });
  if (!limited.allowed) {
    return NextResponse.json(
      {
        data: null,
        error: { code: 'rate_limited', message: 'Too many callback attempts' },
        request_id: crypto.randomUUID(),
      },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': Math.ceil(limited.resetMs / 1000).toString(),
        },
      }
    );
  }
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'));

  if (!code) {
    return redirectTo(origin, '/login?error=missing_code');
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    logger.warn('oauth_exchange_failed', {
      code: oauthErrorCode(error),
    });
    return redirectTo(origin, `/login?error=${oauthErrorCode(error)}`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return redirectTo(origin, '/login?error=no_session');
  }

  // Idempotent profile bootstrap. Runs once per new account; subsequent
  // sign-ins are no-ops because of the upsert.
  let profile;
  try {
    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      (typeof metadata.full_name === 'string' && metadata.full_name) ||
      (typeof metadata.name === 'string' && metadata.name) ||
      null;
    const fullName = rawName?.trim().slice(0, 100) || null;
    const rawAvatar = typeof metadata.avatar_url === 'string' ? metadata.avatar_url : null;
    let avatarUrl: string | null = null;
    if (rawAvatar && rawAvatar.length <= 500) {
      try {
        if (new URL(rawAvatar).protocol === 'https:') avatarUrl = rawAvatar;
      } catch {
        // Ignore malformed provider metadata; the user can still sign in.
      }
    }
    profile = await prisma.profile.upsert({
      where: { id: user.id },
      update: {},
      create: {
        id: user.id,
        email: user.email ?? '',
        name: fullName,
        avatarUrl,
        cohort: new Date().getFullYear(),
      },
    });

    // Allocate the public member id once, immediately. Safe to call on every
    // sign-in: it returns the existing id if one is already set.
    await allocateMemberId(user.id);
  } catch (err) {
    logger.error('profile_upsert_failed', {
      errorName: err instanceof Error ? err.name : 'UnknownError',
    });
    return redirectTo(origin, '/login?error=profile_init');
  }

  const needsOnboarding =
    !profile.name || !profile.branch || !profile.year || !profile.role;
  const destination = needsOnboarding ? '/onboarding' : next;

  return redirectTo(origin, destination);
}
