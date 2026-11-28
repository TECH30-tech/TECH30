'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface LeaderboardRow {
  user_id: string;
  name: string | null;
  total_points: number;
  rank: number;
}

interface Props {
  communitySlug?: string;
}

export function Leaderboard({ communitySlug }: Props) {
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qs = communitySlug ? `?community=${encodeURIComponent(communitySlug)}` : '';
    fetch(`/api/leaderboard${qs}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json: { data: LeaderboardRow[] | null; error: { message: string } | null }) => {
        if (!json.error) setRows(json.data ?? []);
      })
      .finally(() => setLoading(false));
  }, [communitySlug]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Leaderboard</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500">No scores yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Member</TableHead>
                <TableHead className="text-right">Points</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.user_id}>
                  <TableCell>{row.rank}</TableCell>
                  <TableCell>{row.name ?? 'Anonymous'}</TableCell>
                  <TableCell className="text-right font-mono">{row.total_points}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
