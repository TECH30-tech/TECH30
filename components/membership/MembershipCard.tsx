'use client';

import { useRef } from 'react';
import html2canvas from 'html2canvas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { MembershipCard as MembershipCardType } from '@/types/membership';

interface Props {
  card: MembershipCardType;
}

export function MembershipCard({ card }: Props) {
  const cardRef = useRef<HTMLDivElement>(null);

  async function handleDownload() {
    if (!cardRef.current) return;
    const canvas = await html2canvas(cardRef.current, {
      backgroundColor: null,
      scale: 2,
    });
    const link = document.createElement('a');
    link.download = `${card.membership_id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return (
    <div className="flex flex-col items-start gap-4">
      <Card
        ref={cardRef}
        className="w-full max-w-md overflow-hidden border-0 bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 text-white shadow-xl"
      >
        <div className="p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/70">Socializ Member</p>
              <p className="mt-1 font-mono text-sm">{card.membership_id}</p>
            </div>
            <div className="text-right text-xs text-white/70">
              <p>Issued</p>
              <p>{new Date(card.issued_at).toLocaleDateString()}</p>
            </div>
          </div>

          <div className="mt-8">
            <p className="text-2xl font-semibold">{card.name}</p>
            <p className="mt-1 text-sm text-white/80">
              {[card.branch, card.year ? `Year ${card.year}` : null].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>

          {card.communities.length > 0 && (
            <div className="mt-6">
              <p className="text-xs uppercase tracking-wider text-white/70">Communities</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {card.communities.map((c) => (
                  <Badge key={c} variant="secondary" className="bg-white/15 text-white">
                    {c}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {card.interests.length > 0 && (
            <div className="mt-4">
              <p className="text-xs uppercase tracking-wider text-white/70">Interests</p>
              <p className="mt-1 text-sm">{card.interests.join(' · ')}</p>
            </div>
          )}
        </div>
      </Card>

      <Button onClick={handleDownload}>Download as PNG</Button>
    </div>
  );
}
