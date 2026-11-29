import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { allocateMemberId } from '@/lib/member-id';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';
import { clientIp } from '@/lib/http';
import { getEnv } from '@/lib/env';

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

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'));

  const rateLimitKey = `GET:/api/auth/callback:${clientIp(request)}`;
  const rateLimitResult = rateLimit(rateLimitKey, { rpm: getEnv().RATE_LIMIT_RPM });
  if (!rateLimitResult.allowed) {
    logger.warn('callback_rate_limited', { key: rateLimitKey });
    return NextResponse.redirect(`${origin}/login?error=rate_limited`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    logger.warn('oauth_exchange_failed', {
      code: oauthErrorCode(error),
      message: error.message,
    });
    return NextResponse.redirect(
      `${origin}/login?error=${oauthErrorCode(error)}`
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login?error=no_session`);
  }

  // Idempotent profile bootstrap. Runs once per new account; subsequent
  // sign-ins are no-ops because of the upsert.
  let profile;
  try {
    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
    const fullName =
      (typeof metadata.full_name === 'string' && metadata.full_name) ||
      (typeof metadata.name === 'string' && metadata.name) ||
      null;
    profile = await prisma.profile.upsert({
      where: { id: user.id },
      update: {},
      create: {
        id: user.id,
        email: user.email ?? '',
        name: fullName,
        avatarUrl:
          typeof metadata.avatar_url === 'string' ? metadata.avatar_url : null,
        cohort: new Date().getFullYear(),
      },
    });

    // Allocate the public member id once, immediately. Safe to call on every
    // sign-in: it returns the existing id if one is already set.
    await allocateMemberId(user.id);
  } catch (err) {
    logger.error('profile_upsert_failed', {
      userId: user.id,
      message: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.redirect(`${origin}/login?error=profile_init`);
  }

  const needsOnboarding =
    !profile.name || !profile.branch || !profile.year || !profile.role;
  const destination = needsOnboarding ? '/onboarding' : next;

  return NextResponse.redirect(`${origin}${destination}`);
}
