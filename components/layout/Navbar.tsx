'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useUser } from '@/hooks/useUser';

export function Navbar() {
  const router = useRouter();
  const { profile } = useUser();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="text-lg font-bold text-brand-600">
          Socializ
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/help"
            className="hidden text-sm text-slate-500 hover:text-slate-900 sm:inline"
          >
            API docs
          </Link>
          {profile && (
            <>
              <Link href="/profile" className="flex items-center gap-2">
                <Avatar
                  src={profile.avatar_url}
                  alt={profile.name ?? profile.email}
                  fallback={(profile.name ?? profile.email).charAt(0).toUpperCase()}
                  className="h-8 w-8"
                />
                <span className="hidden text-sm font-medium sm:inline">
                  {profile.name ?? profile.email}
                </span>
              </Link>
              <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
