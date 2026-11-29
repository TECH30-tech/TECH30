import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    // New publishable key (sb_publishable_…). The legacy anon key is accepted
    // as a fallback while deployments are migrated.
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20).optional(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20).optional(),
    // New secret key (sb_secret_…). The legacy service-role key is accepted as
    // a fallback while deployments are migrated.
    SUPABASE_SECRET_KEY: z.string().min(20).optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
    NEXT_PUBLIC_APP_URL: z.string().url(),
    DATABASE_URL: z.string().url(),
    DIRECT_URL: z.string().url().optional(),
    RATE_LIMIT_RPM: z.coerce.number().int().min(1).default(60),
    // /apply, server only. Optional so the app boots without them; the routes
    // that need them answer "not configured".
    GITHUB_TOKEN: z.string().optional(),
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    // ISO 8601 with offset. Parsed in lib/apply so a bad value closes /apply only.
    SUBMISSION_DEADLINE: z.string().optional(),
  })
  .transform((data) => {
    const publishable =
      data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || data.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!publishable) {
      throw new Error(
        'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required (or legacy NEXT_PUBLIC_SUPABASE_ANON_KEY)'
      );
    }
    return {
      ...data,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable,
    };
  });

type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}
