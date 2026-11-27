import type { Metadata } from 'next';
import { VehicleSection } from '@/components/vehicle/VehicleSection';

export const metadata: Metadata = { title: 'Vehicle & Fitment' };

export default function Page() {
  return <VehicleSection />;
}
