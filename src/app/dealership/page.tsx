import type { Metadata } from 'next';
import { DealerLab } from '@/career/dealership/DealerLab';
export const metadata: Metadata = { title: 'Dealership simulation lab' };
export default function Page() { return <DealerLab />; }
