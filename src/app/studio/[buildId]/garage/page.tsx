import type { Metadata } from 'next';
import { Scheduled } from '@/components/shell/Scheduled';

export const metadata: Metadata = { title: '3D Garage' };

export default async function Page({ params }: { params: Promise<{ buildId: string }> }) {
  const { buildId } = await params;
  return <Scheduled id="garage" buildId={buildId} />;
}
