import type { Metadata } from 'next';
import { ExportsSection } from '@/components/exports/ExportsSection';

export const metadata: Metadata = { title: 'Parts & Exports' };

export default function Page() {
  return <ExportsSection />;
}
