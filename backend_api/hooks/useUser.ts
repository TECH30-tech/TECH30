'use client';

import { useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/store/useAuthStore';
import type { Profile } from '@/types/user';

interface ProfileApiResponse {
  data: { profile: Profile } | null;
  error: { message: string } | null;
}

export function useUser() {
  const profile = useAuthStore((s) => s.profile);
  const isLoading = useAuthStore((s) => s.isLoading);
  const setProfile = useAuthStore((s) => s.setProfile);
  const setLoading = useAuthStore((s) => s.setLoading);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    async function load() {
      setLoading(true);
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        if (active) setProfile(null);
        return;
      }
      try {
        const res = await fetch('/api/profile', { cache: 'no-store' });
        const json = (await res.json()) as ProfileApiResponse;
        if (active) setProfile(json.error ? null : json.data?.profile ?? null);
      } catch {
        if (active) setProfile(null);
      }
    }

    load();
    const { data: sub } = supabase.auth.onAuthStateChange(() => load());

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [setProfile, setLoading]);

  return { profile, isLoading };
}
