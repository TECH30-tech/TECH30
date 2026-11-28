'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CommunityWithMembership } from '@/types/community';

interface ApiResponse<T> {
  data: T | null;
  error: { message: string } | null;
}

export function useCommunities() {
  const [communities, setCommunities] = useState<CommunityWithMembership[]>([]);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/communities', { cache: 'no-store' });
      const json = (await res.json()) as ApiResponse<CommunityWithMembership[]>;
      if (json.error) throw new Error(json.error.message);
      setCommunities(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load communities');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { communities, isLoading, error, refresh };
}
