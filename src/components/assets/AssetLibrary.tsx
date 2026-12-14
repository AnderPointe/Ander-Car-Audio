'use client';
/**
 * Asset Library (preview). Lists every manifest row with its production and
 * verification state, and opens generated GLBs in a lazily loaded viewer.
 * Nothing on this page approves fitment or electrical use.
 */
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';

const AssetViewer = dynamic(() => import('./AssetViewer'), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading 3D preview…</div> });

export interface LibraryRow {
  id: string; label: string; category: string; kind: 'sku_candidate' | 'generic_template' | 'style_option';
  brand: string | null; model: string | null; nominal: string | null; eras: string[]; template: string;
  glb: string | null; glbLod1: string | null; thumb: string | null; styleEra: string | null; origin: string | null;
  triangles: number | null; bytes: number | null; bbox: { min: number[]; max: number[] } | null;
  anchors: Array<{ name: string; key: string; channel: string | null; pos: [number, number, number]; max: number }>;
}
interface Gate { id: string; area: string; requirement: string; severity: string }

const KIND = { sku_candidate: 'SKU candidate', generic_template: 'Generic template', style_option: 'Style option' } as const;
const GATE_STATE: Record<string, { s: string; note: string }> = {
  Q01: { s: 'n/a', note: 'generic template' }, Q02: { s: 'blocked', note: 'no reliable dimensions' }, Q03: { s: 'blocked', note: 'needs documented dimensions' },
  Q04: { s: 'pass', note: 'typed anchors tested' }, Q05: { s: 'pass', note: 'named meshes, no decals' }, Q06: { s: 'pass', note: 'generated in-repo' }, Q11: { s: 'pass', note: 'preview_only' },
};

export function AssetLibrary({ rows, gates, collisions }: { rows: LibraryRow[]; gates: Gate[]; collisions: string[] }) {
  const [cat, setCat] = useState('all');
  const [kind, setKind] = useState('all');
  const [era, setEra] = useState('all');
  const [built, setBuilt] = useState<'all' | 'preview' | 'none'>('preview');
  const [q, setQ] = useState('');
  const [showAnchors, setShowAnchors] = useState(true);
  const cats = useMemo(() => [...new Set(rows.map((r) => r.category))].sort(), [rows]);
  const list = useMemo(() => rows.filter((r) =>
    (cat === 'all' || r.category === cat) && (kind === 'all' || r.kind === kind) && (era === 'all' || r.eras.includes(era))
    && (built === 'all' || (built === 'preview' ? !!r.glb : !r.glb))
    && (!q || `${r.id} ${r.label} ${r.brand ?? ''} ${r.model ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [rows, cat, kind, era, built, q]);
  const [sel, setSel] = useState<string | null>(rows.find((r) => r.id === 'AST-0401')?.id ?? null);
  const cur = rows.find((r) => r.id === sel) ?? null;
  const previews = rows.filter((r) => r.glb).length;

  return (
    <main className="flex min-h-screen flex-col bg-ink text-white md:h-screen" data-asset-library>
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-panel px-4 py-2">
        <a href="/studio/local/vehicle" className="text-xs text-muted hover:text-white">← Studio</a>
        <h1 className="text-sm font-semibold">Asset Library <span className="text-muted">· pilot</span></h1>
        <span className="rounded border border-orange/60 bg-orange/10 px-2 py-0.5 text-[11px] font-semibold text-orange" data-preview-banner>
          Preview only — illustrative geometry, not product dimensions, fitment or electrical data
        </span>
        <label className="ml-auto flex items-center gap-1 text-xs text-muted"><input type="checkbox" checked={showAnchors} onChange={(e) => setShowAnchors(e.target.checked)} data-toggle-anchors /> Anchors</label>
        <span className="num text-xs text-muted">{previews} previews · {rows.length} manifest rows · 0 verified</span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="flex max-h-[38vh] w-full shrink-0 flex-col border-b border-line md:max-h-none md:w-[360px] md:border-b-0 md:border-r">
          <div className="grid grid-cols-2 gap-2 border-b border-line p-3 text-xs">
            <input aria-label="Search" placeholder="Search id, label, brand" value={q} onChange={(e) => setQ(e.target.value)} className="col-span-2 rounded border border-line bg-ink px-2 py-1" />
            <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="rounded border border-line bg-ink px-1 py-1"><option value="all">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
            <select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)} className="rounded border border-line bg-ink px-1 py-1"><option value="all">All kinds</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select aria-label="Era" value={era} onChange={(e) => setEra(e.target.value)} className="rounded border border-line bg-ink px-1 py-1"><option value="all">All eras</option>{['1990s', '2000s', '2010s', '2020s'].map((x) => <option key={x}>{x}</option>)}</select>
            <select aria-label="Production" value={built} onChange={(e) => setBuilt(e.target.value as typeof built)} className="rounded border border-line bg-ink px-1 py-1"><option value="preview">Preview generated</option><option value="none">Not started</option><option value="all">Any status</option></select>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto" data-asset-list>
            {list.map((r) => (
              <li key={r.id}>
                <button onClick={() => setSel(r.id)} data-asset-row={r.id} className={`flex w-full items-center gap-3 border-b border-line/60 px-3 py-2 text-left text-xs hover:bg-raise ${sel === r.id ? 'bg-raise' : ''}`}>
                  {r.thumb ? <img src={r.thumb} alt="" width={64} height={40} loading="lazy" className="h-10 w-16 rounded bg-black object-cover" /> : <span className="grid h-10 w-16 place-items-center rounded border border-dashed border-line text-[9px] text-muted">no mesh</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-neutral-100">{r.brand ? `${r.brand} ${r.model}` : r.label}</span>
                    <span className="num block text-[10px] text-muted">{r.id} · {r.category} · {KIND[r.kind]}</span>
                  </span>
                </button>
              </li>
            ))}
            {!list.length && <li className="p-4 text-xs text-muted">No rows match.</li>}
          </ul>
          <p className="num border-t border-line px-3 py-2 text-[10px] text-muted">{list.length} shown</p>
        </aside>
        <section className="relative h-[52vh] min-w-0 shrink-0 md:h-auto md:flex-1 md:shrink" data-viewer>
          {cur?.glb ? <AssetViewer key={cur.id} url={cur.glb} lod1Url={cur.glbLod1} anchors={cur.anchors} showAnchors={showAnchors} /> : (
            <div className="grid h-full place-items-center p-8 text-center text-sm text-muted">
              {cur ? <span>{cur.id} has no generated mesh yet. {cur.kind === 'sku_candidate' ? 'SKU meshes wait on verified identity and dimensions (QA Q01/Q02).' : 'Scheduled for a later batch.'}</span> : 'Select an asset.'}
            </div>
          )}
        </section>
        {cur && (
          <aside className="w-full shrink-0 overflow-y-auto border-t border-line p-4 text-xs md:w-[320px] md:border-l md:border-t-0" data-asset-detail>
            <h2 className="text-sm font-semibold">{cur.brand ? `${cur.brand} ${cur.model}` : cur.label}</h2>
            <p className="num mt-1 text-muted">{cur.id} · {cur.category} · {KIND[cur.kind]} · template {cur.template}</p>
            <dl className="mt-3 grid grid-cols-[110px_1fr] gap-y-1">
              <dt className="text-muted">Nominal class</dt><dd>{cur.nominal ?? '—'}</dd>
              <dt className="text-muted">Dimensions</dt><dd className="text-orange">unknown (not sourced)</dd>
              <dt className="text-muted">Fitment</dt><dd className="text-orange">blocked</dd>
              <dt className="text-muted">Electrical</dt><dd className="text-orange">not approved</dd>
              {cur.styleEra && (<><dt className="text-muted">Styling era</dt><dd>{cur.styleEra} (visual only)</dd></>)}
              {cur.bbox && (<><dt className="text-muted">Preview envelope</dt><dd className="num">{[0, 1, 2].map((i) => ((cur.bbox!.max[i]! - cur.bbox!.min[i]!) * 1000).toFixed(0)).join(' × ')} mm <span className="text-muted">(illustrative)</span></dd></>)}
              {cur.triangles != null && (<><dt className="text-muted">LOD0</dt><dd className="num">{cur.triangles.toLocaleString()} tris · {(cur.bytes! / 1024).toFixed(0)} KB</dd></>)}
            </dl>
            {cur.origin && <p className="mt-3 text-muted"><span className="text-neutral-300">Origin:</span> {cur.origin}</p>}
            {cur.anchors.length > 0 && (
              <>
                <h3 className="mt-4 font-semibold">Anchors ({cur.anchors.length})</h3>
                <ul className="num mt-1 space-y-0.5" data-anchor-list>
                  {cur.anchors.map((a) => <li key={a.name}>{a.name.replace('ANCHOR_', '')} <span className="text-muted">· {a.key}{a.channel ? ` · ${a.channel}` : ''} · ≤{a.max}</span></li>)}
                </ul>
              </>
            )}
            {cur.glb && (
              <>
                <h3 className="mt-4 font-semibold">QA gates</h3>
                <ul className="mt-1 space-y-0.5">
                  {gates.filter((g) => GATE_STATE[g.id]).map((g) => (
                    <li key={g.id}><span className={`num mr-1 ${GATE_STATE[g.id]!.s === 'pass' ? 'text-aqua' : GATE_STATE[g.id]!.s === 'blocked' ? 'text-orange' : 'text-muted'}`}>{g.id} {GATE_STATE[g.id]!.s}</span><span className="text-muted">{g.area}: {GATE_STATE[g.id]!.note}</span></li>
                  ))}
                </ul>
              </>
            )}
            {collisions.length > 0 && <p className="mt-4 text-[10px] text-muted">Workbook source-ID collisions kept as separate rows: {collisions.join('; ')}</p>}
          </aside>
        )}
      </div>
    </main>
  );
}
