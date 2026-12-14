'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatLength, layoutParts, layoutToDxf, layoutToSvg } from '@/engine';
import { useBuildStore } from '@/store/useBuildStore';
import { Section } from '../ui/fields';
import { download } from '../ui/download';
import { useStudio } from '../shell/StudioContext';

const PLANNING_STAMP = 'PLANNING ONLY - NOT FABRICATION-VERIFIED - VEHICLE FIT UNVERIFIED';

export function Fabrication() {
  const { enclosure, gate } = useStudio();
  const result = enclosure.result;
  const project = useBuildStore((s) => s.project);
  const unit = project.display.unit;
  const layout = useMemo(() => (result ? layoutParts(result.cutList) : null), [result]);
  const [pending, setPending] = useState<null | 'svg' | 'dxf'>(null);

  if (!result || !layout) return null;
  const base = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'build';
  const title = `${project.name} — cut sheet`;

  const doExport = (kind: 'svg' | 'dxf', stamp?: string) => {
    if (kind === 'svg') download(`${base}-cut-sheet${stamp ? '-planning' : ''}.svg`, layoutToSvg(layout, unit, title, stamp), 'image/svg+xml');
    else download(`${base}-cut-sheet${stamp ? '-planning' : ''}.dxf`, layoutToDxf(layout, unit, stamp), 'application/dxf');
  };
  const onExport = (kind: 'svg' | 'dxf') => {
    if (gate.state === 'clear') doExport(kind);
    else if (gate.state === 'planning_only') setPending(kind);
  };
  const blocked = gate.state === 'blocked';

  return (
    <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
      <Section
        title="Cut list & exports"
        right={
          <div className="flex gap-1">
            <button className="btn-accent" disabled={blocked} onClick={() => onExport('svg')}>SVG</button>
            <button className="btn-accent" disabled={blocked} onClick={() => onExport('dxf')}>DXF</button>
          </div>
        }
      >
        {blocked && (
          <div className="mb-3 rounded border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300" role="alert">
            Export is blocked by {gate.blocking.length} critical issue{gate.blocking.length > 1 ? 's' : ''}. Fix them first; critical failures cannot be overridden.
            <ul className="mt-1 list-disc pl-5 text-xs">{gate.blocking.map((w) => <li key={w.id}>{w.message}</li>)}</ul>
          </div>
        )}
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wider text-neutral-500">
            <tr><th className="py-1">Part</th><th>Qty</th><th>Width</th><th>Height</th></tr>
          </thead>
          <tbody className="num">
            {result.cutList.map((c) => (
              <tr key={c.name} className="border-t border-line">
                <td className="py-1.5 font-sans">{c.name}</td>
                <td>{c.qty}</td>
                <td>{formatLength(c.widthMm, unit, unit === 'in' ? 3 : 1)}</td>
                <td>{formatLength(c.heightMm, unit, unit === 'in' ? 3 : 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
          <dt className="text-neutral-500">Material</dt><dd className="num text-right">{formatLength(result.materialMm, unit, 3)}</dd>
          <dt className="text-neutral-500">Board area</dt><dd className="num text-right">{(result.sheetAreaM2 * 10.7639).toFixed(1)} ft²</dd>
          <dt className="text-neutral-500">4×8 sheets (+20% waste)</dt><dd className="num text-right">{Math.ceil((result.sheetAreaM2 * 10.7639 * 1.2) / 32)}</dd>
        </dl>
        {result.window && (
          <p id="fab-window-note" className="mt-3 text-xs text-muted">
            Top panel: pocket {formatLength(result.window.pocket.w, unit)} × {formatLength(result.window.pocket.h, unit)}, {formatLength(result.window.pocket.depthMm, unit, 3)} deep; opening cut through {formatLength(result.window.opening.w, unit)} × {formatLength(result.window.opening.h, unit)}; {result.window.holes.length} screw holes. The acrylic sheet is bought separately and isn&apos;t in the board count.
          </p>
        )}
        <p className="mt-3 text-[11px] text-neutral-500">Net sizes, butt joints, no kerf or tool compensation. Apply compensation once, in CAM. Not CNC-validated.</p>
      </Section>
      <Section title="Sheet layout preview">
        <div className="overflow-auto rounded bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: layoutToSvg(layout, unit, title) }} />
      </Section>
      {pending && gate.state === 'planning_only' && (
        <AcknowledgeDialog
          reasons={gate.acknowledge.map((w) => w.message)}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            doExport(pending, PLANNING_STAMP);
            setPending(null);
          }}
        />
      )}
    </div>
  );
}

export function AcknowledgeDialog({ reasons, onCancel, onConfirm }: { reasons: string[]; onCancel: () => void; onConfirm: () => void }) {
  const [ok, setOk] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('input,button:not([disabled])')];
        if (!f.length) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus(); };
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="ack-title" className="w-full max-w-md rounded-lg border border-line bg-panel p-5">
        <h2 id="ack-title" className="text-base font-semibold">Planning-only export</h2>
        <p className="mt-2 text-sm text-muted">This design can&apos;t be checked against a verified vehicle:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-orange">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        <p className="mt-3 text-sm text-muted">The file will be stamped <span className="num text-white">PLANNING ONLY</span>. It is not a CNC-ready or fabrication-verified drawing.</p>
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-[#087d79]" checked={ok} onChange={(e) => setOk(e.target.checked)} />
          I&apos;ll measure the vehicle and material and verify the parts before cutting.
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn-primary" disabled={!ok} onClick={onConfirm}>Export planning copy</button>
        </div>
      </div>
    </div>
  );
}
