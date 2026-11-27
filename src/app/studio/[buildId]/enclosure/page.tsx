import type { Metadata } from 'next';
import { EnclosureSection } from '@/components/cad/EnclosureSection';

export const metadata: Metadata = { title: 'Enclosure & CAD' };

export default function Page() {
  return <EnclosureSection />;
}
