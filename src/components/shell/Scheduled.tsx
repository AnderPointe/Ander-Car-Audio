import Link from 'next/link';
import { sectionById, type SectionId } from '@/store/sections';

/** Registered-but-unreleased module. Server component; no engine values shown. */
export function Scheduled({ id, buildId }: { id: SectionId; buildId: string }) {
  const s = sectionById(id)!;
  return (
    <div className="mx-auto max-w-xl rounded-lg border border-line bg-panel p-8 text-center">
      <p className="text-[11px] uppercase tracking-wider text-orange">Scheduled · Sprint {s.sprint}</p>
      <h1 className="mt-2 text-xl font-semibold">{s.label}</h1>
      <p className="mt-3 text-sm text-muted">{s.summary}</p>
      <p className="mt-6 text-sm">
        <Link className="text-aqua underline-offset-4 hover:underline" href={`/studio/${buildId}/enclosure`}>Open Enclosure &amp; CAD</Link>
        {' · '}
        <Link className="text-aqua underline-offset-4 hover:underline" href={`/studio/${buildId}/electrical`}>Open Electrical &amp; Big 3</Link>
      </p>
    </div>
  );
}
