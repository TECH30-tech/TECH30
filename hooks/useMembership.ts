'use client';

import { useCallback, useEffect, useState } from 'react';
import type { MembershipCard } from '@/types/membership';

interface ApiResponse<T> {
  data: T | null;
  error: { message: string } | null;
}

export function useMembership() {
  const [card, setCard] = useState<MembershipCard | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      const json = (await res.json()) as ApiResponse<{ membership: MembershipCard | null }>;
      if (json.error) throw new Error(json.error.message);
      setCard(json.data?.membership ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load membership');
    } finally {
      setLoading(false);
    }
  }, []);

  const generate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/membership/generate', { method: 'POST' });
      const json = (await res.json()) as ApiResponse<MembershipCard>;
      if (json.error) throw new Error(json.error.message);
      setCard(json.data);
      return json.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate card');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { card, isLoading, error, refresh, generate };
}
