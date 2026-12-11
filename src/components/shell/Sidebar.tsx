'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { SECTIONS } from '@/store/sections';
import { useBuildStore, useUiStore } from '@/store/useBuildStore';
import { download } from '../ui/download';
import { Segmented } from '../ui/fields';
import { AccountPanel } from './AccountPanel';

export function Sidebar({ buildId, userId }: { buildId: string; userId?: string }) {
  const pathname = usePathname();
  const collapsed = useUiStore((s) => s.navCollapsed);
  const toggle = useUiStore((s) => s.toggleNav);
  const project = useBuildStore((s) => s.project);
  const update = useBuildStore((s) => s.update);
  const replace = useBuildStore((s) => s.replace);
  const reset = useBuildStore((s) => s.reset);
  const importError = useBuildStore((s) => s.importError);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <aside
      className={`z-20 flex shrink-0 flex-col border-line bg-panel md:fixed md:inset-y-0 md:left-0 md:border-r ${collapsed ? 'md:w-nav-collapsed' : 'md:w-nav'} border-b md:border-b-0`}
      aria-label="Studio navigation"
    >
      <div className="flex h-hud items-center justify-between gap-2 px-4 md:border-b md:border-line">
        <Link href={`/studio/${buildId}/vehicle`} className="whitespace-nowrap font-bold tracking-tight" aria-label="AnderAudio Studio home">
          {collapsed ? <span className="hidden md:inline text-aqua">AA</span> : null}
          <span className={collapsed ? 'md:hidden' : ''}>
            Ander<span className="text-aqua">Audio</span> <span className="text-orange">Studio</span>
          </span>
        </Link>
        <button className="btn hidden md:inline-block" onClick={toggle} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!collapsed}>
          {collapsed ? '»' : '«'}
        </button>
      </div>

      <Link
        href={`/studio/${buildId}/dashboard`}
        data-dashboard-link
        className={`mx-2 mt-2 rounded px-3 py-2 text-xs text-neutral-300 hover:bg-white/5 ${collapsed ? 'md:hidden' : ''}`}
      >
        ◎ Dashboard
      </Link>
      <Link href={'/studio/'+buildId+'/manufacturers'} data-manufacturer-link className={`mx-2 rounded px-3 py-2 text-xs text-neutral-300 hover:bg-white/5 ${collapsed?'md:hidden':''}`}>Manufacturers</Link>
      <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible md:pt-3">
        {SECTIONS.map((s) => {
          const href = `/studio/${buildId}/${s.id}`;
          const active = pathname === href;
          const base = 'group flex shrink-0 items-center gap-3 rounded px-3 py-2 text-sm transition';
          const label = (
            <>
              <span className={`num hidden w-8 text-[10px] ${collapsed ? 'md:inline' : 'md:hidden'}`}>{s.short}</span>
              <span className={collapsed ? 'md:hidden' : ''}>{s.label}</span>
              {!s.released && (
                <span className={`ml-auto rounded border border-line px-1.5 text-[10px] text-neutral-500 ${collapsed ? 'md:hidden' : ''}`}>Sprint {s.sprint}</span>
              )}
            </>
          );
          return s.released ? (
            <Link
              key={s.id}
              href={href}
              aria-current={active ? 'page' : undefined}
              title={collapsed ? s.label : undefined}
              className={`${base} ${active ? 'bg-teal font-semibold text-white' : 'text-neutral-300 hover:bg-raise hover:text-white'}`}
            >
              {label}
            </Link>
          ) : (
            <span key={s.id} aria-disabled="true" title={`${s.label} — scheduled for Sprint ${s.sprint}`} className={`${base} cursor-not-allowed text-neutral-600`}>
              {label}
            </span>
          );
        })}
      </nav>

      <div className={`mt-auto hidden space-y-3 border-t border-line p-4 md:block ${collapsed ? 'md:hidden' : ''}`}>
        <label className="block">
          <span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">Build</span>
          <input
            aria-label="Build name"
            className="w-full rounded border border-line bg-ink px-2 py-1 text-sm focus:border-teal focus:outline-none"
            value={project.name}
            maxLength={120}
            onChange={(e) => update((p) => ({ ...p, name: e.target.value || 'Untitled' }))}
          />
        </label>
        <Segmented
          label="Units"
          value={project.display.unit}
          options={[{ value: 'in', label: 'Inches' }, { value: 'mm', label: 'mm' }]}
          onChange={(unit) => update((p) => ({ ...p, display: { unit } }))}
        />
        <div className="flex flex-wrap gap-1">
          <button className="btn" onClick={() => download(`${slug(project.name)}.anderaudio.json`, JSON.stringify(project, null, 2), 'application/json')}>Export</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import</button>
          <button className="btn" onClick={() => confirmReset(reset)} title="Click twice within 3 s">New</button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f || f.size > 1_000_000) return;
            try {
              replace(JSON.parse(await f.text()));
            } catch {
              replace(null);
            }
          }}
        />
        {importError && <p className="text-xs text-orange" role="alert">Import rejected — {importError}</p>}
        <AccountPanel buildId={buildId} userId={userId} />
      </div>
    </aside>
  );
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'build';
}

function confirmReset(reset: () => void) {
  const w = window as unknown as { __aaReset?: number };
  if (w.__aaReset && Date.now() - w.__aaReset < 3000) {
    reset();
    w.__aaReset = 0;
  } else {
    w.__aaReset = Date.now();
  }
}
