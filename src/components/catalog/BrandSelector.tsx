'use client';
import { AUDIO_BRANDS } from '@/catalog/brands';
import { BRAND_TIERS, BRAND_TIER_LABELS, type BrandCategory } from '@/catalog/brandTypes';
export function BrandSelector({category,selected,onChange,max=64}:{category:BrandCategory|'all';selected:readonly string[];onChange:(ids:string[])=>void;max?:number}){
 const available=AUDIO_BRANDS.filter(b=>category==='all'||b.categories.includes(category));
 return <div className="brand-controls">
  <label>Add preferred manufacturer
    <select aria-label="Add preferred manufacturer" value="" disabled={selected.length>=max} onChange={e=>{if(e.target.value&&!selected.includes(e.target.value))onChange([...selected,e.target.value]);}}>
      <option value="">Choose manufacturer…</option>
      {BRAND_TIERS.map(t=><optgroup key={t} label={BRAND_TIER_LABELS[t]}>{available.filter(b=>b.tier===t&&!selected.includes(b.id)).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>)}
    </select>
  </label>
  <div className="flex flex-wrap gap-2" aria-label="Selected manufacturers">{selected.map(id=><button key={id} type="button" className="brand-chip" disabled={selected.length>max} onClick={()=>onChange(selected.filter(x=>x!==id))} aria-label={'Remove '+(AUDIO_BRANDS.find(b=>b.id===id)?.name??id)}>{AUDIO_BRANDS.find(b=>b.id===id)?.name??id} ×</button>)}</div>
 </div>;
}
