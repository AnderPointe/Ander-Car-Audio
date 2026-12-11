import type { Metadata } from 'next';
import { BrandLibrary } from '@/components/catalog/BrandLibrary';
export const metadata: Metadata={title:'Manufacturer Intelligence'};
export default function Page(){return <BrandLibrary/>}
