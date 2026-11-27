import { redirect } from 'next/navigation';
import { DEFAULT_SECTION, LOCAL_BUILD_ID } from '@/store/sections';

export default function StudioIndex() {
  redirect(`/studio/${LOCAL_BUILD_ID}/${DEFAULT_SECTION}`);
}
