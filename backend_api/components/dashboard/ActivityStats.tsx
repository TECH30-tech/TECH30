import { Activity, Award, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface ActivityStatsProps {
  totalPoints: number;
  actions: number;
  communitiesJoined: number;
}

export function ActivityStats({ totalPoints, actions, communitiesJoined }: ActivityStatsProps) {
  const stats = [
    { label: 'Total points', value: totalPoints.toLocaleString(), Icon: Award },
    { label: 'Actions logged', value: actions.toLocaleString(), Icon: Activity },
    { label: 'Communities', value: communitiesJoined.toString(), Icon: Users },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {stats.map(({ label, value, Icon }) => (
        <Card key={label}>
          <CardContent className="flex items-center justify-between p-6">
            <div>
              <p className="text-sm text-slate-500">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
            <div className="rounded-full bg-brand-50 p-3 text-brand-600">
              <Icon className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
