import type { Metadata } from 'next';
import { Scheduled } from '@/components/shell/Scheduled';

export const metadata: Metadata = { title: 'AI System Pairer' };

export default async function Page({ params }: { params: Promise<{ buildId: string }> }) {
  const { buildId } = await params;
  return <Scheduled id="pairer" buildId={buildId} />;
}
