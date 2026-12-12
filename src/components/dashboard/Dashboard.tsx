'use client';
/**
 * AnderAudio dashboard — layout and proportions follow the reference
 * (1293 × 803 reference-pixel composition, centred). All sizes are em; the
 * container font-size is the scale, so the composition holds at any width.
 * Below 1100 px wide the cards stack in a single column.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useStudio } from '@/components/shell/StudioContext';
import { useBuildStore, useUiStore } from '@/store/useBuildStore';
import { useSyncStore } from '@/cloud/state';
import { listBuilds } from '@/cloud/api';
import { supabaseBrowser } from '@/lib/supabase/client';
import { buildMasterBom, CATEGORY_LABEL } from '@/exports/master';
import { SECTIONS } from '@/store/sections';
import { presetById } from '@/garage/presets';
import { footprint } from '@/rack/analyze';
import {
  MILESTONE_LABEL,
  MILESTONE_TONE,
  batteryReserve,
  costByCategory,
  lastSaved,
  milestones as buildMilestones,
  niceMax,
  power,
  relativeTime,
  requirements,
  savedBuilds,
  warningCounts,
  type DashboardInput,
} from '@/dashboard/model';
import { DashedBars, DotBar, DotRing, StatusPill, TickGauge, toneColor } from './primitives';
import { VehicleCard } from './VehicleCard';

const REF_W = 1293;
const REF_H = 803;
const usd = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `$${Math.round(n)}`);
const two = (n: number) => String(Math.max(0, n)).padStart(2, '0');
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

function useScale() {
  const [s, setS] = useState({ wide: true, scale: 1 });
  useEffect(() => {
    const on = () => {
      const w = window.innerWidth, h = window.innerHeight;
      const wide = w >= 1100;
      setS({ wide, scale: wide ? Math.max(0.72, Math.min((w * 0.86) / REF_W, (h * 0.712) / REF_H, (h - 112) / REF_H, 1.6)) : Math.min(1.15, w / 430) });
    };
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return s;
}

function useCloudCount(): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    const sb = supabaseBrowser();
    if (!sb) return;
    void sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      try {
        setN((await listBuilds(sb, data.user.id)).length);
      } catch {
        /* count stays unknown */
      }
    });
  }, []);
  return n;
}

const Arrow = () => (
  <svg viewBox="0 0 16 16" className="h-[0.8em] w-[0.8em]" aria-hidden>
    <path d="M5 11l6-6M6 5h5v5" fill="none" stroke="var(--dash-orange)" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

function CardHead({ id, title, sub, right }: { id: string; title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-[0.6em]">
      <div className="min-w-0">
        <h3 id={id} className="dash-title truncate">{title}</h3>
        {sub && <p className="dash-sub mt-[0.25em] truncate">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Dashboard() {
  const studio = useStudio();
  const { d, enclosure, gate, rackGate, buildId } = studio;
  const project = useBuildStore((s) => s.project);
  const revision = useBuildStore((s) => s.revision);
  const lastSavedAt = useBuildStore((s) => s.lastSavedAt);
  const theme = useUiStore((s) => s.dashTheme);
  const setTheme = useUiStore((s) => s.setDashTheme);
  const sync = useSyncStore();
  const cloudCount = useCloudCount();
  const { wide, scale } = useScale();
  const [batteryView, setBatteryView] = useState<'coverage' | 'reserve'>('coverage');
  const master = useMemo(() => buildMasterBom(project, d, enclosure.result), [project, d, enclosure.result]);

  const input: DashboardInput = {
    project, d, master, gate, rackGate,
    cloudBuildCount: cloudCount,
    cloud: sync.id ? { status: sync.status, serverRevision: sync.serverRevision, savedAt: sync.savedAt } : null,
    revision, lastSavedAt,
  };
  const saved = savedBuilds(input);
  const warn = warningCounts(d);
  const reqs = requirements(input);
  const outstanding = reqs.filter((r) => !r.done).length;
  const battery = batteryReserve(d);
  const pw = power(project, d);
  const ms = buildMilestones(input);
  const order = { blocked: 0, in_progress: 1, todo: 2, completed: 3 } as const;
  const shownMs = [...ms].sort((a, b) => order[a.status] - order[b.status]).slice(0, 4);
  const nextMs = ms.find((m) => m.status !== 'completed') ?? null;
  const cost = costByCategory(master);
  const costMax = niceMax(Math.max(...cost.flatMap((c) => [c.needed, c.ordered, c.have])));
  const last = lastSaved(input);
  const nav = SECTIONS.filter((s) => s.released);

  const grid = wide
    ? { width: `${REF_W}em`, height: `${REF_H}em`, display: 'grid', gridTemplateColumns: 'minmax(0, 629fr) minmax(0, 657fr)', gridTemplateRows: 'minmax(0, 470fr) minmax(0, 325fr)', gap: '8em' }
    : { width: '100%', display: 'flex', flexDirection: 'column' as const, gap: '12em' };

  return (
    <div className="dash relative flex min-h-screen flex-col" data-theme={theme} data-layout={wide ? 'wide' : 'stack'} style={{ fontSize: `${scale}px` }}>
      {/* Floating navigation (outside the reference composition). */}
      <header className={`z-20 flex flex-wrap items-center gap-[0.6em] px-[1.5em] pt-[1.25em] ${wide ? 'absolute inset-x-0 top-0' : ''}`} style={{ fontSize: `${Math.max(12, 13 * Math.min(scale, 1.2))}px` }}>
        <Link href={`/studio/${buildId}/dashboard`} className="mr-2 font-semibold tracking-tight">
          Ander<span style={{ color: 'var(--dash-orange)' }}>Audio</span>
        </Link>
        <nav aria-label="Studio sections" onFocus={(e) => (e.target as HTMLElement).scrollIntoView?.({ block: 'nearest', inline: 'nearest' })} className={`flex gap-1 ${wide ? 'flex-wrap' : 'order-last -mx-[0.25em] w-full flex-nowrap overflow-x-auto whitespace-nowrap px-[0.25em] [scrollbar-width:none]'}`}>
          <span className="dash-pill" aria-current="page">Dashboard</span>
          {nav.map((s) => (
            <Link key={s.id} href={`/studio/${buildId}/${s.id}`} className="rounded-full px-3 py-1 text-[0.85em] opacity-70 hover:opacity-100">{s.label}</Link>
          ))}
          <Link href={'/studio/'+buildId+'/manufacturers'} className="rounded-full px-3 py-1 text-[0.85em] opacity-70 hover:opacity-100">Manufacturers</Link>
        </nav>
        <button type="button" className="dash-pill ml-auto" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? 'Dark' : 'Light'} theme
        </button>
      </header>

      <main id="dashboard-main" className={`flex flex-1 ${wide ? 'items-center justify-center' : 'px-[12em] py-[16em]'}`}>
        <div style={grid} data-testid="dash-grid">
          {/* Row 1, left: vehicle showroom */}
          <div style={wide ? undefined : { height: '480em' }}>
            <VehicleCard theme={theme} />
          </div>

          {/* Row 1, right */}
          <div style={wide ? { display: 'grid', gridTemplateRows: 'minmax(0, 113fr) minmax(0, 349fr)', gap: '8em', minHeight: 0 } : { display: 'flex', flexDirection: 'column', gap: '12em' }}>
            <div style={{ display: 'grid', gridTemplateColumns: wide ? 'repeat(3, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: wide ? '8em' : '12em', minHeight: 0 }}>
              <StatCard id="stat-builds" title="Saved Builds" value={two(saved.count)} pill={<StatusPill tone={saved.tone}>{saved.label}</StatusPill>} bar={<DotBar fill={saved.fill} tone={saved.tone === 'gray' ? 'green' : saved.tone} />} />
              <StatCard
                id="stat-warnings"
                title="Engineering Warnings"
                value={two(warn.total)}
                pill={<StatusPill tone={warn.critical ? 'red' : warn.total ? 'orange' : 'green'}>{warn.critical ? `${warn.critical} critical` : warn.total ? 'Review' : 'All clear'}</StatusPill>}
                bar={<DotBar fill={warn.total ? Math.max(0.08, warn.critical / warn.total) : 1} tone={warn.critical ? 'red' : warn.total ? 'orange' : 'green'} />}
                href={`/studio/${buildId}/electrical`}
              />
              <StatCard
                id="stat-requirements"
                title="Outstanding Requirements"
                value={two(outstanding)}
                pill={<StatusPill tone={outstanding ? 'amber' : 'green'}>{outstanding ? `${reqs.length - outstanding} of ${reqs.length} done` : 'Complete'}</StatusPill>}
                bar={<DotBar fill={(reqs.length - outstanding) / reqs.length} tone="amber" />}
                list={reqs.filter((r) => !r.done).map((r) => r.label)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 318fr) minmax(0, 331fr)' : 'minmax(0, 1fr)', gap: wide ? '8em' : '12em', minHeight: 0 }}>
              <section aria-labelledby="card-battery" className="dash-card flex flex-col p-[1em]" style={wide ? undefined : { minHeight: '22em' }} data-testid="card-battery">
                <CardHead
                  id="card-battery"
                  title="Battery Reserve"
                  sub={`Full-tilt demand · ${battery.demandAmps} A`}
                  right={
                    <select aria-label="Battery metric" className="dash-pill cursor-pointer appearance-none border-0 pr-[1.6em]" value={batteryView} onChange={(e) => setBatteryView(e.target.value as 'coverage' | 'reserve')}>
                      <option value="coverage">Charging</option>
                      <option value="reserve">Reserve</option>
                    </select>
                  }
                />
                <div className="relative grid flex-1 place-items-center">
                  <DotRing fill={battery.coveragePct / 100} tone={battery.coveragePct >= 100 ? 'green' : battery.coveragePct >= 80 ? 'amber' : 'red'} size={14.5} />
                  <div className="absolute text-center" data-testid="battery-readout">
                    {batteryView === 'coverage' ? (
                      <>
                        <p className="text-[0.5625em]" style={{ color: toneColor(battery.deficitAmps > 0 ? 'red' : 'green') }}>{battery.deficitAmps > 0 ? `−${battery.deficitAmps} A deficit` : 'No deficit'}</p>
                        <p className="dash-num text-[2.25em] leading-none">{battery.coveragePct}<span className="text-[0.4em]">%</span></p>
                        <p className="dash-sub mt-[0.3em] text-[0.5625em]">alternator {battery.alternatorAmps} A of {battery.demandAmps} A</p>
                      </>
                    ) : (
                      <>
                        <p className="text-[0.5625em]" style={{ color: 'var(--dash-sub)' }}>{battery.usableAh} Ah usable</p>
                        <p className="dash-num text-[2.25em] leading-none">{battery.reserveMinutes === null ? '∞' : battery.reserveMinutes}<span className="text-[0.4em]">{battery.reserveMinutes === null ? '' : ' min'}</span></p>
                        <p className="dash-sub mt-[0.3em] text-[0.5625em]">{battery.reserveMinutes === null ? 'charging keeps up at full tilt' : 'until the bank is drained at full tilt'}</p>
                      </>
                    )}
                  </div>
                </div>
              </section>

              <section aria-labelledby="card-milestones" className="dash-card flex flex-col p-[1.375em] pb-[1em]" data-testid="card-milestones">
                <CardHead
                  id="card-milestones"
                  title={`Installation Milestones (${ms.length})`}
                  sub={`${ms.filter((m) => m.status === 'completed').length} completed`}
                  right={<Link href={`/studio/${buildId}/exports`} aria-label="Open parts and exports" className="dash-btn h-[1.9em] w-[1.9em]"><Arrow /></Link>}
                />
                <ul className="mt-[1.1em] flex flex-1 flex-col justify-between gap-[0.4em]">
                  {shownMs.map((m) => (
                    <li key={m.id} data-milestone={m.id} data-status={m.status} className="dash-inner flex items-center gap-[1.25em] px-[1.4em] py-[0.7em]">
                      <span className="h-[0.45em] w-[0.45em] shrink-0 rounded-full" style={{ background: toneColor(MILESTONE_TONE[m.status]) }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.8125em]">{m.label}</span>
                        <span className="dash-sub block truncate text-[0.625em]">{m.detail}</span>
                      </span>
                      <StatusPill tone={MILESTONE_TONE[m.status]}>{MILESTONE_LABEL[m.status]}</StatusPill>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          {/* Row 2 */}
          <div style={wide ? { gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: 'minmax(0, 318fr) minmax(0, 416fr) minmax(0, 154fr) minmax(0, 381fr)', gap: '8em', minHeight: 0 } : { display: 'flex', flexDirection: 'column', gap: '12em' }}>
            <section aria-labelledby="card-power" className="dash-card flex flex-col p-[1em]" style={wide ? undefined : { minHeight: '22em' }} data-testid="card-power">
              <CardHead id="card-power" title="Total RMS" sub={`Final impedance ${pw.finalOhms} Ω`} right={<span className="dash-pill">Sub load</span>} />
              <div className="relative grid flex-1 place-items-center">
                <TickGauge fill={pw.loadPct === null ? null : pw.loadPct / 100} tone="orange" size={14.5} />
                <div className="absolute text-center" data-testid="power-readout">
                  <p className="text-[0.5625em]" style={{ color: toneColor(pw.loadPct === null ? 'red' : pw.loadPct > 100 ? 'red' : 'green') }}>
                    {pw.loadPct === null ? 'Load unsafe or unknown' : `${pw.loadPct}% of sub rating`}
                  </p>
                  <p className="dash-num text-[2.25em] leading-none">{pw.systemRms.toLocaleString()}<span className="text-[0.4em]"> W</span></p>
                  <p className="dash-sub mt-[0.3em] text-[0.5625em]">to subs: {pw.deliveredToSubs === null ? '—' : pw.deliveredToSubs.toLocaleString()} / {pw.ratedToSubs.toLocaleString()} W</p>
                </div>
              </div>
            </section>

            <section aria-labelledby="card-cost" className="dash-card flex flex-col p-[1em]" style={wide ? undefined : { minHeight: '20em' }} data-testid="card-cost">
              <CardHead
                id="card-cost"
                title="Component & Install Cost"
                sub={`${usd(master.budget.pricedTotal)} priced · ${master.budget.unpricedCount} missing prices`}
                right={<span className="dash-pill">{project.purchasing.budgetUsd === null ? 'No budget set' : `Budget ${usd(project.purchasing.budgetUsd)}`}</span>}
              />
              <div className="mt-[1.4em] flex justify-end gap-[1.2em] text-[0.625em]" style={{ color: 'var(--dash-sub)' }}>
                {[['Needed', 'orange'], ['Ordered', 'amber'], ['Have', 'green']].map(([l, t]) => (
                  <span key={l} className="flex items-center gap-[0.4em]"><span className="h-[0.6em] w-[0.6em] rounded-full" style={{ background: toneColor(t as 'orange') }} />{l}</span>
                ))}
              </div>
              <div className="min-h-0 flex-1 pt-[0.4em]">
                <DashedBars
                  groups={cost.map((c) => [c.needed, c.ordered, c.have])}
                  series={[{ name: 'Needed', tone: 'orange' }, { name: 'Ordered', tone: 'amber' }, { name: 'Have', tone: 'green' }]}
                  max={costMax}
                  labels={cost.map((c) => CATEGORY_LABEL[c.category].split(' ')[0]!)}
                  yLabel={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : `${Math.round(v)}`)}
                />
              </div>
            </section>

            <div style={{ display: 'grid', gridTemplateRows: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '8em', minHeight: 0 }}>
              <DateCard id="card-last-saved" label="Last Saved" value={fmtDate(last.at)} sub={last.at ? `rev ${last.revision} · ${relativeTime(last.at)} · ${last.where}` : 'Not saved yet'} />
              <DateCard id="card-next" label="Next Milestone" value={nextMs ? nextMs.label : 'All done'} sub={nextMs ? `${ms.filter((m) => m.status !== 'completed').length} remaining` : 'Every milestone completed'} small />
            </div>

            <PlacementCard />
          </div>
        </div>
      </main>
    </div>
  );
}

function StatCard({ id, title, value, pill, bar, href, list }: { id: string; title: string; value: string; pill: React.ReactNode; bar: React.ReactNode; href?: string; list?: string[] }) {
  return (
    <section aria-labelledby={id} className="dash-card flex flex-col justify-between px-[1em] pb-[1.1em] pt-[1em]" data-testid={id} title={list?.length ? list.join('\n') : undefined}>
      <h3 id={id} className="dash-title">{href ? <Link href={href} className="hover:underline">{title}</Link> : title}</h3>
      <div className="mt-[0.2em] flex items-center gap-[0.6em]">
        <span className="dash-num text-[1.75em] leading-none" data-testid={`${id}-value`}>{value}</span>
        {pill}
      </div>
      <div className="mt-[0.9em]">{bar}</div>
    </section>
  );
}

function DateCard({ id, label, value, sub, small = false }: { id: string; label: string; value: string; sub: string; small?: boolean }) {
  return (
    <section aria-labelledby={id} className="dash-card flex flex-col justify-between overflow-hidden p-[0.5625em]" data-testid={id}>
      <h3 id={id} className="dash-sub px-[0.4em] pt-[0.4em] text-[0.75em]" style={{ color: 'var(--dash-sub)' }}>{label}</h3>
      <div className="dash-inner min-w-0 px-[0.55em] py-[0.8em]">
        <p className={`${small ? 'line-clamp-2 text-[0.95em]' : 'truncate text-[1.125em]'} font-[400] leading-tight`}>{value}</p>
        <p className="dash-sub mt-[0.3em] truncate text-[0.625em]">{sub}</p>
      </div>
    </section>
  );
}

/** Top-down placement and wiring overview, styled like the reference's map card. */
function PlacementCard() {
  const { buildId, d } = useStudio();
  const project = useBuildStore((s) => s.project);
  const preset = presetById(project.vehicle.presetId);
  const L = preset.shell.length, W = preset.shell.width;
  const cargoDepth = project.vehicle.cargoMm.depth ?? preset.shell.nominalCargo.depth;
  const cargoW = project.vehicle.cargoMm.width ?? preset.shell.nominalCargo.width;
  const ext = project.enclosure.externalMm;
  const encRot = d.fit.rotated;
  const encX = encRot ? ext.depth : ext.width;
  const encZ = encRot ? ext.width : ext.depth;
  // Vehicle frame drawn left→right = rear→front (x = −z), width vertical.
  const vbW = L + 1400, vbH = vbW / 1.55;
  const vb = { x: -vbW / 2, y: -vbH / 2 + 250, w: vbW, h: vbH };
  const rearX = -L / 2 + 150, cargoFrontX = rearX + cargoDepth;
  const encCx = cargoFrontX - 12.7 - encZ / 2;
  const battery = { x: L / 2 - preset.shell.hoodLength * 0.45, y: -W * 0.3 };
  const ampX = project.rack.enabled ? encCx - encZ / 2 - 20 - project.rack.depthMm / 2 : encCx;
  const route = [battery, { x: battery.x - 300, y: -W * 0.42 }, { x: -L * 0.05, y: -W * 0.42 }, { x: ampX + 120, y: -W * 0.3 }, { x: ampX, y: 0 }];
  const ft = project.electrical.powerRunFt;
  const streets = Array.from({ length: 9 }, (_, i) => vb.x + ((i + 1) * vb.w) / 8);
  return (
    <section aria-labelledby="card-placement" className="dash-card flex flex-col p-[1.375em] pb-[0.6em]" data-testid="card-placement" style={{ minHeight: 0 }}>
      <CardHead
        id="card-placement"
        title="Placement & Wiring"
        sub={`${preset.hero ? 'Expedition MAX' : preset.label} · ${project.vehicle.cargoMm.depth ? 'measured cargo' : 'estimated cargo'}`}
        right={<Link href={`/studio/${buildId}/garage`} aria-label="Open the 3D garage" className="dash-btn h-[1.9em] w-[1.9em]"><Arrow /></Link>}
      />
      <div className="relative mt-[1em] min-h-[12em] flex-1 overflow-hidden rounded-[1em]" style={{ background: 'var(--dash-map)' }}>
        <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Top-down component placement and main power route">
          {streets.map((x, i) => <line key={i} x1={x} x2={x - 400} y1={vb.y} y2={vb.y + vb.h} stroke="var(--dash-map-line)" strokeWidth={30} />)}
          {[0.25, 0.55, 0.8].map((f, i) => <line key={`h${i}`} x1={vb.x} x2={vb.x + vb.w} y1={vb.y + vb.h * f} y2={vb.y + vb.h * f - 120} stroke="var(--dash-map-line)" strokeWidth={30} />)}
          <rect x={-L / 2} y={-W / 2} width={L} height={W} rx={260} fill="var(--dash-inner)" stroke="var(--dash-faint)" strokeWidth={10} />
          <rect x={rearX} y={-cargoW / 2} width={cargoDepth} height={cargoW} rx={40} fill="none" stroke="var(--dash-amber)" strokeWidth={8} strokeDasharray={project.vehicle.cargoMm.depth ? undefined : '30 22'} />
          <rect x={encCx - encZ / 2} y={-encX / 2} width={encZ} height={encX} rx={20} fill="var(--dash-faint)" />
          {project.rack.enabled && (
            <g transform={`translate(${ampX} 0) rotate(90)`}>
              <rect x={-project.rack.widthMm / 2} y={-project.rack.depthMm / 2} width={project.rack.widthMm} height={project.rack.depthMm} rx={16} fill="none" stroke="var(--dash-sub)" strokeWidth={6} />
              {project.rack.placements.map((p) => {
                const f = footprint(p);
                return <rect key={p.id} x={f.body.x0} y={-f.body.y1} width={f.w} height={f.l} rx={10} fill="var(--dash-faint)" />;
              })}
            </g>
          )}
          <polyline points={route.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="var(--dash-orange)" strokeWidth={34} strokeLinejoin="round" strokeLinecap="round" />
          <line x1={ampX} y1={0} x2={encCx} y2={0} stroke="var(--dash-orange)" strokeWidth={26} strokeDasharray="50 46" strokeLinecap="round" />
          <circle cx={battery.x} cy={battery.y} r={210} fill="var(--dash-orange)" opacity={0.25} />
          <circle cx={battery.x} cy={battery.y} r={120} fill="var(--dash-orange)" />
          <circle cx={battery.x} cy={battery.y} r={46} fill="#fff" />
          <circle cx={ampX} cy={0} r={90} fill="#fff" stroke="var(--dash-orange)" strokeWidth={36} />
        </svg>
        <p className="absolute bottom-[0.9em] left-[1.1em] text-[0.875em]" style={{ color: 'var(--dash-sub)' }} data-testid="placement-summary">
          {ft} ft main run · {d.mainWire.awg ?? '—'} AWG{d.mainWire.runs > 1 ? ` × ${d.mainWire.runs}` : ''} · {project.electrical.amps.length} amp{project.electrical.amps.length === 1 ? '' : 's'}
        </p>
      </div>
    </section>
  );
}
