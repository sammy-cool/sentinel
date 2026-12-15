import { DashboardClient } from '@/components/DashboardClient';

export const metadata = {
  title: 'Dashboard | Sentinel',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function DashboardPage() {
  return <DashboardClient />;
}
