import type { Metadata } from 'next';
import { ElectricalSection } from '@/components/electrical/ElectricalSection';

export const metadata: Metadata = { title: 'Electrical & Big 3' };

export default function Page() {
  return <ElectricalSection />;
}
