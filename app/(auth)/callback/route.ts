import { NextResponse, type NextRequest } from 'next/server';

// Convenience redirect so /callback?... and /api/auth/callback?... both work.
export function GET(request: NextRequest) {
  const url = new URL(request.url);
  url.pathname = '/api/auth/callback';
  return NextResponse.redirect(url);
}
