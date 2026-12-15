import { EmbeddedDashboardClient } from '@/components/EmbeddedDashboardClient';

export const metadata = {
  title: 'Project overview | Sentinel',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function EmbeddedDashboardPage() {
  return <EmbeddedDashboardClient />;
}
