import { redirect } from 'next/navigation';
import { DEFAULT_SECTION } from '@/store/sections';

export default async function BuildIndex({ params }: { params: Promise<{ buildId: string }> }) {
  const { buildId } = await params;
  redirect(`/studio/${buildId}/${DEFAULT_SECTION}`);
}
