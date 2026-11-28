import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const metadata = {
  title: 'API Reference | TECH30',
  description: 'Routes, auth, rate limits, request and response shapes for the TECH30 API.',
};

interface Endpoint {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  auth: 'public' | 'optional' | 'required';
  rateLimit: string;
  request?: { description?: string; body?: string; params?: string };
  response: string;
  notes?: string[];
}

interface Group {
  name: string;
  description: string;
  endpoints: Endpoint[];
}

const GROUPS: Group[] = [
  {
    name: 'Health',
    description: 'Service liveness probe.',
    endpoints: [
      {
        method: 'GET',
        path: '/api/health',
        summary: 'Liveness check. Pings Postgres via Prisma.',
        auth: 'public',
        rateLimit: '600 rpm / IP',
        response: `{
  "data": { "status": "ok", "timestamp": "2026-05-29T10:00:00.000Z" },
  "error": null,
  "requestId": "abc123def4"
}`,
      },
    ],
  },
  {
    name: 'Auth',
    description: 'OAuth callback. Browser sign-in uses the Supabase client directly; the callback finalizes the session and creates the profile row.',
    endpoints: [
      {
        method: 'GET',
        path: '/api/auth/callback?code=...&next=/dashboard',
        summary: 'OAuth code exchange. Idempotently upserts the profile row, then redirects to `next` (defaults to `/dashboard`).',
        auth: 'public',
        rateLimit: 'global default (60 rpm / IP)',
        response: `302 Redirect to \`next\` on success, or \`/login?error=...\` on failure.`,
        notes: [
          'Configure this URL as a redirect URL in Supabase Auth → Providers.',
          'Errors are surfaced as `?error=missing_code | auth_callback | no_session | profile_init`.',
        ],
      },
    ],
  },
  {
    name: 'Profile',
    description: 'The signed-in user\'s own profile and derived membership card.',
    endpoints: [
      {
        method: 'GET',
        path: '/api/profile',
        summary: 'Fetch the current user\'s profile, joined communities, and membership card (null if not generated).',
        auth: 'required',
        rateLimit: 'global default',
        response: `{
  "data": {
    "profile": { /* Profile */ },
    "communities": [ /* Community[] */ ],
    "membership": { /* MembershipCard | null */ }
  },
  "error": null,
  "requestId": "..."
}`,
      },
      {
        method: 'PATCH',
        path: '/api/profile',
        summary: 'Update name, branch, year, interests.',
        auth: 'required',
        rateLimit: '20 rpm / IP',
        request: {
          body: `{
  "name": "Ada Lovelace",       // required, 2–100 chars
  "branch": "Computer Science", // optional
  "year": 2,                    // optional, 1–5
  "interests": ["ml", "design"] // optional, max 10
}`,
        },
        response: `{ "data": Profile, "error": null, "requestId": "..." }`,
      },
    ],
  },
  {
    name: 'Membership',
    description: 'Membership card issuance and public lookup.',
    endpoints: [
      {
        method: 'POST',
        path: '/api/membership/generate',
        summary: 'Allocate the caller a membership id (idempotent) and return their card.',
        auth: 'required',
        rateLimit: '5 rpm / IP',
        response: `{
  "data": {
    "membership_id": "T30-202605-A3F9K",
    "name": "Ada Lovelace",
    "branch": "Computer Science",
    "year": 2,
    "communities": ["KIIT Hub Community", "TECH 30"],
    "interests": ["ml", "design"],
    "avatar_url": null,
    "issued_at": "2026-05-29T..."
  },
  "error": null,
  "requestId": "..."
}`,
        notes: [
          'Membership ID format: `T30-YYYYMM-XXXXX` (5-char nanoid from a 32-symbol alphabet). Legacy `SLZ-` IDs issued earlier remain valid.',
          'Re-calling after a card exists is a no-op that returns the existing card.',
        ],
      },
      {
        method: 'GET',
        path: '/api/membership/{id}',
        summary: 'Public membership card lookup by id.',
        auth: 'public',
        rateLimit: '120 rpm / IP',
        request: {
          params: '`id` must match `/^(T30|SLZ)-\\d{6}-[A-Z0-9]{5}$/i` (`SLZ-` IDs issued earlier remain valid).',
        },
        response: `{ "data": MembershipCard, "error": null, "requestId": "..." }`,
        notes: ['Invalid id format → 400 `bad_request`. Unknown id → 404 `not_found`.'],
      },
    ],
  },
  {
    name: 'Communities',
    description: 'Community catalogue and membership operations.',
    endpoints: [
      {
        method: 'GET',
        path: '/api/communities',
        summary: 'List active communities. If signed in, each item has `is_member` set.',
        auth: 'optional',
        rateLimit: 'global default',
        response: `{
  "data": [
    {
      "id": "...",
      "name": "KIIT Hub Community",
      "slug": "kiit-hub",
      "description": "...",
      "icon_url": null,
      "product_url": "https://...",
      "is_active": true,
      "is_member": false
    }
  ],
  "error": null,
  "requestId": "..."
}`,
      },
      {
        method: 'POST',
        path: '/api/communities',
        summary: 'Join a community (idempotent; upserts the membership row).',
        auth: 'required',
        rateLimit: '30 rpm / IP',
        request: { body: `{ "community_id": "uuid" }` },
        response: `{ "data": { "joined": true }, "error": null, "requestId": "..." }`,
      },
    ],
  },
  {
    name: 'Leaderboard',
    description: 'Top 20 scores, optionally filtered by community slug.',
    endpoints: [
      {
        method: 'GET',
        path: '/api/leaderboard?community={slug}',
        summary: 'Top 20 leaderboard rows, optionally scoped to a community slug.',
        auth: 'public',
        rateLimit: 'global default',
        response: `{
  "data": [
    { "user_id": "...", "name": "Ada Lovelace", "total_points": 1280, "rank": 1 }
  ],
  "error": null,
  "requestId": "..."
}`,
      },
    ],
  },
  {
    name: 'Tickets',
    description: 'Per-user support tickets.',
    endpoints: [
      {
        method: 'GET',
        path: '/api/tickets',
        summary: "List the current user's tickets, newest first.",
        auth: 'required',
        rateLimit: 'global default',
        response: `{ "data": Ticket[], "error": null, "requestId": "..." }`,
      },
      {
        method: 'POST',
        path: '/api/tickets',
        summary: 'Open a new ticket.',
        auth: 'required',
        rateLimit: '10 rpm / IP',
        request: {
          body: `{
  "title": "Card not loading",          // required, 5–200 chars
  "description": "Long description…",   // optional, ≤ 2000 chars
  "community_id": "uuid",               // optional
  "priority": "low" | "medium" | "high" // default "medium"
}`,
        },
        response: `{ "data": Ticket, "error": null, "requestId": "..." }`,
      },
    ],
  },
];

const ERRORS = [
  { code: 'unauthorized', status: 401, when: 'Caller has no Supabase session and route requires auth.' },
  { code: 'forbidden', status: 403, when: 'Authenticated but action not allowed (reserved for future use).' },
  { code: 'not_found', status: 404, when: 'Resource missing.' },
  { code: 'conflict', status: 409, when: 'Unique constraint violation (e.g., duplicate slug).' },
  { code: 'bad_request', status: 400, when: 'Malformed body, FK violation, or bad route parameter.' },
  { code: 'validation_error', status: 422, when: 'Body fails Zod schema. `details` contains the issue list.' },
  { code: 'rate_limited', status: 429, when: 'Token bucket exhausted. Response has `Retry-After`.' },
  { code: 'internal_error', status: 500, when: 'Unhandled exception. Inspect `requestId` in server logs.' },
];

const authBadge = {
  public: { variant: 'secondary' as const, label: 'Public' },
  optional: { variant: 'outline' as const, label: 'Optional auth' },
  required: { variant: 'success' as const, label: 'Auth required' },
};

const methodColor: Record<Endpoint['method'], string> = {
  GET: 'bg-emerald-100 text-emerald-800',
  POST: 'bg-blue-100 text-blue-800',
  PATCH: 'bg-amber-100 text-amber-800',
  DELETE: 'bg-red-100 text-red-800',
};

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">
      <code>{children}</code>
    </pre>
  );
}

export default function HelpPage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
          <div>
            <Link href="/" className="text-sm font-medium text-slate-500 hover:text-slate-900">
              ← TECH30
            </Link>
            <h1 className="mt-1 text-3xl font-bold">API Reference</h1>
            <p className="mt-1 text-sm text-slate-500">
              Routes, auth, rate limits, and response shapes for the TECH30 API.
            </p>
          </div>
          <Link
            href="/dashboard"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
          >
            Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-10 px-6 py-10">
        <Card>
          <CardHeader>
            <CardTitle>Conventions</CardTitle>
            <CardDescription>How every endpoint behaves.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-700">
            <p>
              Every response is JSON shaped as{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">{'{ data, error, requestId }'}</code>.
              On success <code className="rounded bg-slate-100 px-1.5 py-0.5">error</code> is{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">null</code>; on failure{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">data</code> is{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">null</code> and{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">error</code> is{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5">
                {'{ code, message, details? }'}
              </code>
              .
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Auth</strong> is cookie-based (Supabase Auth). Browser clients sign in via{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5">supabase.auth.signInWithPassword</code>{' '}
                or{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5">signInWithOAuth</code>.
                Server routes read the session from cookies.
              </li>
              <li>
                <strong>Rate limit</strong> is per <code className="rounded bg-slate-100 px-1.5 py-0.5">(method, path, IP)</code> token bucket. 429 responses include{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5">Retry-After</code>.
              </li>
              <li>
                <strong>requestId</strong> is generated per request; include it in bug reports.
              </li>
            </ul>
          </CardContent>
        </Card>

        {GROUPS.map((group) => (
          <section key={group.name} className="space-y-4">
            <div>
              <h2 className="text-2xl font-semibold">{group.name}</h2>
              <p className="text-sm text-slate-500">{group.description}</p>
            </div>
            <div className="space-y-4">
              {group.endpoints.map((ep) => {
                const auth = authBadge[ep.auth];
                return (
                  <Card key={`${ep.method} ${ep.path}`}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={cn(
                            'rounded-md px-2 py-1 text-xs font-bold',
                            methodColor[ep.method]
                          )}
                        >
                          {ep.method}
                        </span>
                        <code className="text-sm font-medium">{ep.path}</code>
                        <Badge variant={auth.variant}>{auth.label}</Badge>
                        <Badge variant="outline" className="font-mono">
                          {ep.rateLimit}
                        </Badge>
                      </div>
                      <CardDescription className="mt-2">{ep.summary}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      {ep.request?.params && (
                        <div>
                          <p className="mb-1 font-semibold">Path / query parameters</p>
                          <p className="text-slate-700">{ep.request.params}</p>
                        </div>
                      )}
                      {ep.request?.body && (
                        <div>
                          <p className="mb-1 font-semibold">Request body</p>
                          <CodeBlock>{ep.request.body}</CodeBlock>
                        </div>
                      )}
                      <div>
                        <p className="mb-1 font-semibold">Response</p>
                        <CodeBlock>{ep.response}</CodeBlock>
                      </div>
                      {ep.notes && ep.notes.length > 0 && (
                        <ul className="list-disc space-y-1 pl-5 text-slate-700">
                          {ep.notes.map((n, i) => (
                            <li key={i}>{n}</li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        ))}

        <section className="space-y-3">
          <h2 className="text-2xl font-semibold">Error codes</h2>
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">code</th>
                    <th className="px-4 py-2 font-medium">HTTP</th>
                    <th className="px-4 py-2 font-medium">When</th>
                  </tr>
                </thead>
                <tbody>
                  {ERRORS.map((e) => (
                    <tr key={e.code} className="border-b last:border-0">
                      <td className="px-4 py-2 font-mono text-xs">{e.code}</td>
                      <td className="px-4 py-2 font-mono text-xs">{e.status}</td>
                      <td className="px-4 py-2 text-slate-700">{e.when}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl font-semibold">cURL examples</h2>
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div>
                <p className="mb-1 text-sm font-semibold">Health check</p>
                <CodeBlock>{`curl -s http://localhost:3000/api/health`}</CodeBlock>
              </div>
              <div>
                <p className="mb-1 text-sm font-semibold">List communities (no auth)</p>
                <CodeBlock>{`curl -s http://localhost:3000/api/communities`}</CodeBlock>
              </div>
              <div>
                <p className="mb-1 text-sm font-semibold">Authenticated: get profile</p>
                <CodeBlock>{`curl -s http://localhost:3000/api/profile \\
  -H "Cookie: sb-access-token=...; sb-refresh-token=..."`}</CodeBlock>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  );
}
