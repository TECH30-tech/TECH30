'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MembershipCard } from '@/components/membership/MembershipCard';
import { useMembership } from '@/hooks/useMembership';

export default function MembershipPage() {
  const { card, isLoading, error, generate } = useMembership();

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Membership</h1>
        <p className="text-sm text-slate-500">Your Socializ membership card.</p>
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : card ? (
        <MembershipCard card={card} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>No card yet</CardTitle>
            <CardDescription>
              Generate your Socializ membership card with a unique member ID.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={generate}>Generate card</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
