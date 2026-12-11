'use client';
/** Dashboard drawing primitives (pure SVG/CSS; sizes in em so they scale with the layout). */
import type { Tone } from '@/dashboard/model';

const TONE_VAR: Record<Tone, string> = { green: 'var(--dash-green)', red: 'var(--dash-red)', orange: 'var(--dash-orange)', amber: 'var(--dash-amber)', gray: 'var(--dash-gray)' };
const TONE_BG: Record<Tone, string> = { green: 'var(--dash-green-bg)', red: 'var(--dash-red-bg)', orange: 'var(--dash-orange-bg)', amber: 'var(--dash-amber-bg)', gray: 'var(--dash-gray-bg)' };
export const toneColor = (t: Tone) => TONE_VAR[t];

export function StatusPill({ tone, children, className = '' }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-[0.6em] py-[0.15em] text-[0.625em] ${className}`} style={{ color: TONE_VAR[tone], background: TONE_BG[tone] }}>
      {children}
    </span>
  );
}

/** Two-row dotted progress strip (the reference's ":::::" bars). */
export function DotBar({ fill, tone, columns = 64 }: { fill: number; tone: Tone; columns?: number }) {
  const on = Math.round(Math.max(0, Math.min(1, fill)) * columns);
  return (
    <svg viewBox={`0 0 ${columns * 3} 7`} className="block h-[0.5em] w-full" preserveAspectRatio="none" aria-hidden>
      {Array.from({ length: columns }, (_, i) => (
        <g key={i} fill={i < on ? TONE_VAR[tone] : 'var(--dash-faint)'}>
          <rect x={i * 3} y={0} width={1.6} height={2.6} rx={0.6} />
          <rect x={i * 3} y={4.4} width={1.6} height={2.6} rx={0.6} />
        </g>
      ))}
    </svg>
  );
}

/** Dotted ring (Battery Health style): dashes of alternating length; `fill` of the ring in tone, the rest faint. */
export function DotRing({ fill, tone, size = 15 }: { fill: number; tone: Tone; size?: number }) {
  const n = 64;
  const on = Math.round(Math.max(0, Math.min(1, fill)) * n);
  return (
    <svg viewBox="-110 -110 220 220" style={{ width: `${size}em`, height: `${size}em` }} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const len = i % 4 === 0 ? 7 : i % 2 === 0 ? 3.5 : 1.8;
        const r = 100;
        return (
          <line
            key={i}
            x1={Math.cos(a) * r}
            y1={Math.sin(a) * r}
            x2={Math.cos(a) * (r - len)}
            y2={Math.sin(a) * (r - len)}
            stroke={i < on ? TONE_VAR[tone] : 'var(--dash-faint)'}
            strokeWidth={3}
            strokeLinecap="round"
          />
        );
      })}
      {Array.from({ length: 40 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2;
        return <circle key={`d${i}`} cx={Math.cos(a) * 84} cy={Math.sin(a) * 84} r={0.9} fill="var(--dash-faint)" />;
      })}
    </svg>
  );
}

/** Tick gauge (Avg. Speed style): radial ticks, `fill` coloured clockwise from the top. */
export function TickGauge({ fill, tone, size = 15 }: { fill: number | null; tone: Tone; size?: number }) {
  const n = 120;
  const on = fill === null ? 0 : Math.round(Math.max(0, Math.min(1, fill)) * n);
  return (
    <svg viewBox="-110 -110 220 220" style={{ width: `${size}em`, height: `${size}em` }} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const long = i % 5 === 0 ? 9 : 6;
        return <line key={i} x1={Math.cos(a) * 100} y1={Math.sin(a) * 100} x2={Math.cos(a) * (100 - long)} y2={Math.sin(a) * (100 - long)} stroke={i < on ? TONE_VAR[tone] : 'var(--dash-faint)'} strokeWidth={1.3} strokeLinecap="round" />;
      })}
    </svg>
  );
}

/** Grouped dashed bars (Maintenance Cost style). */
export function DashedBars({ groups, series, max, labels, yLabel }: { groups: number[][]; series: { name: string; tone: Tone }[]; max: number; labels: string[]; yLabel: (v: number) => string }) {
  const W = 360, H = 170, left = 34, bottom = 22, top = 6;
  const plotH = H - bottom - top;
  const gw = (W - left) / groups.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Cost by category and purchase status">
      {[0, 1, 2, 3, 4].map((k) => {
        const y = top + plotH - (plotH * k) / 4;
        return (
          <g key={k}>
            <line x1={left} x2={W} y1={y} y2={y} stroke="var(--dash-faint)" strokeWidth={0.6} />
            <text x={left - 8} y={y + 3} textAnchor="end" fontSize={8.5} fill="var(--dash-sub)">{yLabel((max * k) / 4)}</text>
          </g>
        );
      })}
      {groups.map((vals, gi) => (
        <g key={gi}>
          {vals.map((v, si) => {
            const x = left + gw * gi + gw / 2 + (si - (vals.length - 1) / 2) * 7;
            const h = max > 0 ? (plotH * v) / max : 0;
            return h > 0 ? <line key={si} x1={x} x2={x} y1={top + plotH} y2={top + plotH - h} stroke={TONE_VAR[series[si]!.tone]} strokeWidth={1.6} strokeDasharray="2.2 1.6" /> : null;
          })}
          <text x={left + gw * gi + gw / 2} y={H - 4} textAnchor="middle" fontSize={8.5} fill="var(--dash-sub)">{labels[gi]}</text>
        </g>
      ))}
    </svg>
  );
}
