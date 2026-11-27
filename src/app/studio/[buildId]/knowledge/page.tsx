import type { Metadata } from 'next';
import { Scheduled } from '@/components/shell/Scheduled';

export const metadata: Metadata = { title: 'Knowledge & Guides' };

export default async function Page({ params }: { params: Promise<{ buildId: string }> }) {
  const { buildId } = await params;
  return <Scheduled id="knowledge" buildId={buildId} />;
}
