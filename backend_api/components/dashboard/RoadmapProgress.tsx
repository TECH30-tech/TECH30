import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

interface RoadmapProgressProps {
  total: number;
  completed: number;
}

export function RoadmapProgress({ total, completed }: RoadmapProgressProps) {
  const pct = total > 0 ? (completed / total) * 100 : 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Roadmap progress</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-slate-500">
            {completed} of {total} items complete
          </p>
          <p className="text-sm font-medium">{Math.round(pct)}%</p>
        </div>
        <Progress value={pct} className="mt-3" />
      </CardContent>
    </Card>
  );
}
