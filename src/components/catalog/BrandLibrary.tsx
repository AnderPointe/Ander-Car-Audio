'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AUDIO_BRANDS } from '@/catalog/brands';
import { BRAND_CATEGORIES, BRAND_CATEGORY_LABELS, BRAND_TIERS, BRAND_TIER_LABELS, ENGINEERING_TARGET_METADATA, type BrandCategory, type BrandTier, type EngineeringTargets } from '@/catalog/brandTypes';
import { activeBrandIds, brandIdFor, filterBrands, findUnresolvedBrandIds, componentAllowed } from '@/catalog/brandFilters';
import { catalog, componentById } from '@/catalog/catalog';
import { useBuildStore, useUiStore } from '@/store/useBuildStore';
import { useStudio } from '@/components/shell/StudioContext';
import { BrandSelector } from './BrandSelector';
export function BrandLibrary(){
 const {buildId,d}=useStudio();
 const project=useBuildStore(s=>s.project),setPrefs=useBuildStore(s=>s.setBrandPreferences),setTargets=useBuildStore(s=>s.setEngineeringTargets);
 const theme=useUiStore(s=>s.dashTheme),setTheme=useUiStore(s=>s.setDashTheme);
 const [category,setCategory]=useState<BrandCategory|'all'>('all'),[tier,setTier]=useState<BrandTier|'all'>('all'),[query,setQuery]=useState(''),[openBrand,setOpenBrand]=useState<string|null>(null);
 const prefs=project.brandPreferences,override=category!=='all'&&prefs.categoryPreferences[category]!==undefined;
 const selected=category==='all'?prefs.preferredBrandIds:override?activeBrandIds(category,prefs):activeBrandIds(category,prefs).filter(id=>{const b=AUDIO_BRANDS.find(b=>b.id===id);return !b||b.categories.includes(category);});
 const items=catalog().components;
 const q=query.trim().toLowerCase();
 const matching=filterBrands(AUDIO_BRANDS,{category,tier}).filter(b=>!q||filterBrands([b],{search:q}).length>0||items.some(c=>brandIdFor(c.brand)===b.id&&(category==='all'||c.category===category)&&[c.model,c.sku??''].some(x=>x.toLowerCase().includes(q))));
 const componentIds=[project.sub.componentId,project.electrical.alternator.componentId,...project.electrical.amps.map(a=>a.componentId),...project.electrical.batteries.map(b=>b.componentId),...project.components.map(c=>c.componentId),...project.rack.placements.map(p=>p.componentId)];
 const savedIds=[...new Set(componentIds.filter((id):id is string=>!!id))];
 const retained=savedIds.map(componentById).filter(c=>c!==undefined);
 const missingComponents=savedIds.filter(id=>!componentById(id));
 const unresolved=findUnresolvedBrandIds(AUDIO_BRANDS,prefs,retained.map(c=>brandIdFor(c.brand)??c.brand));
 const updateIds=(ids:string[])=>{if(ids.length>(category==='all'?64:32))return;if(category==='all')setPrefs({...prefs,preferredBrandIds:ids});else setPrefs({...prefs,categoryPreferences:{...prefs.categoryPreferences,[category]:ids}});};
 const clearOverride=()=>{if(category==='all')return;const next={...prefs.categoryPreferences};delete next[category];setPrefs({...prefs,categoryPreferences:next});};
 return <div className="dash brand-library min-h-screen" data-theme={theme}>
  <header className="brand-header"><Link href={'/studio/'+buildId+'/dashboard'}>← Dashboard</Link><Link href={'/studio/'+buildId+'/enclosure'}>Enclosure</Link><Link href={'/studio/'+buildId+'/electrical'}>Electrical</Link><Link href={'/studio/'+buildId+'/garage'}>Garage</Link><Link href={'/studio/'+buildId+'/exports'}>Parts &amp; Exports</Link><button type="button" onClick={()=>setTheme(theme==='light'?'dark':'light')} aria-label={'Switch to '+(theme==='light'?'dark':'light')+' theme'}>{theme==='light'?'Dark':'Light'} theme</button></header>
  <main className="brand-main">
   <div><p className="brand-muted">AnderAudio Studio / Build preferences</p><h1>Manufacturer Intelligence</h1><p className="brand-muted">61 proposed manufacturers · 11 functional categories · Existing catalog specifications retain their own evidence.</p></div>
   <section className="brand-card brand-controls" aria-label="Brand preferences">
    <h2>Selection mode</h2>
    <div className="flex flex-wrap gap-2">{(['unrestricted','preferred','exclusive'] as const).map(mode=><button key={mode} type="button" aria-pressed={prefs.mode===mode} onClick={()=>setPrefs({...prefs,mode})} className="brand-chip">{mode[0]?.toUpperCase()+mode.slice(1)}</button>)}</div>
    <p className="brand-muted">{prefs.mode==='exclusive'?'Only selected brands are eligible for new catalog picks. Previously selected components remain unchanged.':prefs.mode==='preferred'?'Preferred brands appear first; other catalog products remain available.':'All catalog brands are available.'}</p>
    <div className="brand-category-grid" aria-label="Manufacturer categories">{(['all',...BRAND_CATEGORIES] as const).map(c=><button key={c} type="button" className="brand-chip" aria-pressed={category===c} onClick={()=>{setCategory(c);setOpenBrand(null)}}>{c==='all'?'All categories':BRAND_CATEGORY_LABELS[c]}</button>)}</div>
    {category!=='all'&&<div className="flex flex-wrap items-center gap-2"><span>{override?'Category override':'Inherits global preferences'}</span>{override?<button className="brand-chip" onClick={clearOverride}>Use global preferences</button>:<button className="brand-chip" disabled={selected.length>32} onClick={()=>updateIds([...selected])}>Set category override</button>}<button className="brand-chip" onClick={()=>updateIds([])}>Clear category preferences</button></div>}
    <BrandSelector category={category} selected={selected} onChange={updateIds} max={category==='all'?64:32}/>
    {category!=='all'&&!override&&selected.length>32&&<p>Too many inherited preferences for a category override. Clear category preferences to choose up to 32; global preferences will remain unchanged.</p>}
    {!!unresolved.length&&<p role="status">Unresolved manufacturer references (preserved): {unresolved.join(', ')}</p>}
    {!!missingComponents.length&&<p role="status">Saved catalog IDs not present in the current catalog (preserved): {missingComponents.join(', ')}</p>}
    {prefs.mode==='exclusive'&&retained.some(c=>!componentAllowed(c,prefs))&&<div><h3>Retained selections outside exclusive preferences</h3>{retained.filter(c=>!componentAllowed(c,prefs)).map(c=><p key={c.id}>{c.brand} {c.model} — retained</p>)}</div>}
   </section>
   <div className="brand-controls brand-filter"><label>Search brands, models or SKUs<input aria-label="Search manufacturers" value={query} onChange={e=>setQuery(e.target.value)} /></label><label>Brand tier<select value={tier} onChange={e=>setTier(e.target.value as BrandTier|'all')}><option value="all">All tiers</option>{BRAND_TIERS.map(t=><option key={t} value={t}>{BRAND_TIER_LABELS[t]}</option>)}</select></label></div>
   <p className="brand-muted" role="status">{matching.length} manufacturers · {AUDIO_BRANDS.filter(b=>b.identityStatus==='verified').length} independently audited directory identities</p>
   {BRAND_TIERS.map(t=>{const group=matching.filter(b=>b.tier===t);return group.length>0&&<section key={t} aria-label={BRAND_TIER_LABELS[t]}><h2>{BRAND_TIER_LABELS[t]}</h2><div className="brand-grid">{group.map(b=>{const models=items.filter(c=>brandIdFor(c.brand)===b.id&&(category==='all'||c.category===category));const checked=selected.includes(b.id);return <article className="brand-card" key={b.id}><div className="flex items-start justify-between gap-2"><h3>{b.name}</h3><button type="button" className="brand-chip" aria-label={(checked?'Remove preference for ':'Prefer ')+b.name} aria-pressed={checked} disabled={selected.length>(category==='all'?64:32)||(!checked&&selected.length>=(category==='all'?64:32))} onClick={()=>updateIds(checked?selected.filter(x=>x!==b.id):[...selected,b.id])}>{checked?'★':'☆'}</button></div><p className="brand-muted">{b.identityStatus==='verified'?'Audited identity':'Pending identity review'} · {models.length} catalog models</p><p className="brand-muted">{b.categories.map(c=>BRAND_CATEGORY_LABELS[c]).join(' · ')}</p><button type="button" className="brand-chip" aria-expanded={openBrand===b.id} onClick={()=>setOpenBrand(openBrand===b.id?null:b.id)}>View models</button>{openBrand===b.id&&<div className="space-y-2">{models.length?models.map(c=><div className="brand-model" key={c.id}><strong>{c.model}</strong><p>{c.sku??'SKU not published'} · {c.verification==='manufacturer_spec'?'Manufacturer spec':'Retailer-listed'} · {c.price.usd===null?'Price unknown':'$'+c.price.usd.toLocaleString()}</p><p className="brand-muted">{c.readiness.recommendable?'Catalog-ready; system compatibility still required':'Manual selection only'}{componentAllowed(c,prefs)?'':' · Outside exclusive preferences'}</p><Link href={'/studio/'+buildId+'/'+(c.category==='subwoofer'?'enclosure':'electrical')}>Open workspace →</Link></div>):<p>No catalog models yet. No specifications have been inferred.</p>}</div>}</article>})}</div></section>})}
   <section className="brand-card"><h2>Custom / unlisted manufacturer</h2><p>Use the existing manual subwoofer, amplifier, battery or alternator controls. Manual entries are not automatically recommended or marked verified.</p><div className="flex flex-wrap gap-3"><Link href={'/studio/'+buildId+'/enclosure'}>Manual subwoofer entry</Link><Link href={'/studio/'+buildId+'/electrical'}>Manual electrical entry</Link></div></section>
   <section className="brand-card brand-controls" aria-label="Engineering planning targets"><h2>Engineering planning targets</h2><p>Advisory only. Critical validation, equipment limits and export gates are independent.</p>{(Object.keys(ENGINEERING_TARGET_METADATA) as (keyof EngineeringTargets)[]).map(k=>{const m=ENGINEERING_TARGET_METADATA[k];const bounds=k==='maxVoltageDropPct'?[0.5,15]:k==='minPortAreaSqInPerCuFt'?[4,40]:k==='maxPortVelocityMs'?[5,50]:[0,150];return <label key={k}>{m.label}<input type="number" min={bounds[0]} max={bounds[1]} step="0.1" value={project.engineeringTargets[k]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=bounds[0]!&&n<=bounds[1]!)setTargets({...project.engineeringTargets,[k]:n})}}/><span className="brand-muted">{m.classification} · {m.disclaimer}</span></label>})}{d.planningDiagnostics.map(x=><p key={x.id} role="status">{x.message}</p>)}</section>
   <footer className="brand-muted">Tiers and directory categories are editorial proposals, not safety or performance ratings. Model evidence, selected component IDs, and the canonical engineering engine remain authoritative.</footer>
  </main>
 </div>;
}
