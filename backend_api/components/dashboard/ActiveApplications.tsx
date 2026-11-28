import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/lib/utils';

interface ApplicationItem {
  id: string;
  community_name: string;
  status: 'pending' | 'approved' | 'rejected';
  applied_at: string;
}

interface Props {
  applications: ApplicationItem[];
}

const statusVariant = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
} as const;

export function ActiveApplications({ applications }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Active applications</CardTitle>
      </CardHeader>
      <CardContent>
        {applications.length === 0 ? (
          <p className="text-sm text-slate-500">No applications in progress.</p>
        ) : (
          <ul className="divide-y">
            {applications.map((app) => (
              <li key={app.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium">{app.community_name}</p>
                  <p className="text-xs text-slate-500">Applied {formatDate(app.applied_at)}</p>
                </div>
                <Badge variant={statusVariant[app.status]}>{app.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
