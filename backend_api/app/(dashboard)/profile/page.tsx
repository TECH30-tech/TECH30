import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProfileForm } from '@/components/profile/ProfileForm';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import type { Profile } from '@/types/user';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await prisma.profile.findUnique({ where: { id: user.id } });
  if (!profile) {
    return <p className="text-sm text-slate-500">Profile not found.</p>;
  }

  const view: Profile = {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    branch: profile.branch,
    year: profile.year,
    interests: profile.interests,
    avatar_url: profile.avatarUrl,
    membership_id: profile.membershipId,
    created_at: profile.createdAt.toISOString(),
    updated_at: profile.updatedAt.toISOString(),
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-sm text-slate-500">Update how you appear across Socializ.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Personal info</CardTitle>
          <CardDescription>This is shown on your membership card.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={view} />
        </CardContent>
      </Card>
    </div>
  );
}
