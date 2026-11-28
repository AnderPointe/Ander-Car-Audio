import type { Metadata } from 'next';
import { GarageSection } from '@/components/garage/GarageSection';

export const metadata: Metadata = { title: '3D Garage' };

export default function Page() {
  return <GarageSection />;
}
