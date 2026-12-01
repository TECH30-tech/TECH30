import { type NextRequest } from 'next/server';
import { buildCsp } from '@/lib/csp';
import { updateSession } from '@/lib/supabase/middleware';

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const response = await updateSession(request);

  response.headers.set('x-nonce', nonce);
  response.headers.set('Content-Security-Policy', buildCsp(nonce));

  return response;
}

export const config = {
  matcher: [
    // Run on everything except static assets, image optimisation and API routes.
    '/((?!_next/static|_next/image|api|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
