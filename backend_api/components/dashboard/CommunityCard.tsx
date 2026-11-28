'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { CommunityWithMembership } from '@/types/community';

interface Props {
  community: CommunityWithMembership;
  onJoin?: (id: string) => Promise<void> | void;
}

export function CommunityCard({ community, onJoin }: Props) {
  const [joining, setJoining] = useState(false);

  async function handleJoin() {
    if (!onJoin) return;
    setJoining(true);
    try {
      await onJoin(community.id);
    } finally {
      setJoining(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>{community.name}</CardTitle>
            <CardDescription className="mt-1 line-clamp-2">
              {community.description}
            </CardDescription>
          </div>
          {community.is_member && <Badge variant="success">Joined</Badge>}
        </div>
      </CardHeader>
      <CardContent className="flex items-center gap-2">
        {community.product_url && (
          <a
            href={community.product_url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
          >
            Visit <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </a>
        )}
        {!community.is_member && (
          <Button size="sm" onClick={handleJoin} disabled={joining || !onJoin}>
            {joining ? 'Joining…' : 'Join'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
