import { AUDIO_BRANDS } from './brands';
import { normalizeBrandKey } from './brandEvidence';
import type { AudioBrand, BrandCategory, BrandPreferences, BrandTier } from './brandTypes';
import type { CatalogComponent } from './catalog';
export const CUSTOM_UNLISTED_BRAND_ID='__custom_unlisted__';
export interface BrandFilterResult {primary:AudioBrand[];secondary:AudioBrand[];retainedSelections:AudioBrand[];unresolvedBrandIds:string[]}
export function brandIdFor(name:string,brands:readonly AudioBrand[]=AUDIO_BRANDS):string|undefined{
 const key=normalizeBrandKey(name);
 return brands.find(b=>[b.id,b.name,...b.aliases].some(a=>normalizeBrandKey(a)===key))?.id;
}
export function findUnresolvedBrandIds(brands:readonly AudioBrand[],prefs:BrandPreferences,selectedBrandIds:readonly string[]=[]):string[]{
 const known=new Set(brands.map(b=>b.id));
 return [...new Set([...selectedBrandIds,...prefs.preferredBrandIds,...Object.values(prefs.categoryPreferences).flatMap(ids=>ids??[])])].filter(id=>!!id&&id!==CUSTOM_UNLISTED_BRAND_ID&&!known.has(id));
}
export function activeBrandIds(category:BrandCategory,prefs:BrandPreferences):readonly string[]{
 return prefs.categoryPreferences[category]??prefs.preferredBrandIds;
}
export function resolveCategoryBrands(brands:readonly AudioBrand[],category:BrandCategory,prefs:BrandPreferences,selectedBrandIds:readonly string[]=[]):BrandFilterResult{
 const items=brands.filter(b=>b.categories.includes(category)),preferred=new Set(activeBrandIds(category,prefs)),selected=new Set(selectedBrandIds);
 const primary=prefs.mode==='unrestricted'?items:items.filter(b=>preferred.has(b.id));
 return {primary,secondary:prefs.mode==='preferred'?items.filter(b=>!preferred.has(b.id)):[],retainedSelections:prefs.mode==='exclusive'?brands.filter(b=>selected.has(b.id)&&!primary.includes(b)):[],unresolvedBrandIds:findUnresolvedBrandIds(brands,prefs,selectedBrandIds)};
}
export function filterBrands(brands:readonly AudioBrand[],query:{category?:BrandCategory|'all';tier?:BrandTier|'all';search?:string}):AudioBrand[]{
 const q=normalizeBrandKey(query.search??'');
 return brands.filter(b=>(!query.category||query.category==='all'||b.categories.includes(query.category))&&(!query.tier||query.tier==='all'||query.tier===b.tier)&&(!q||[b.name,b.id,...b.aliases].some(x=>normalizeBrandKey(x).includes(q))));
}
// Manual eligibility is independent of recommendation readiness. Existing saved items are never deleted.
export function componentAllowed(c:CatalogComponent,prefs:BrandPreferences):boolean{
 if(prefs.mode!=='exclusive')return true;
 const id=brandIdFor(c.brand);
 return !!id&&activeBrandIds(c.category,prefs).includes(id);
}
export function preferenceRank(c:CatalogComponent,prefs:BrandPreferences):number{
 if(prefs.mode!=='preferred')return 0;
 const id=brandIdFor(c.brand);return id&&activeBrandIds(c.category,prefs).includes(id)?0:1;
}
export function filterCatalogComponents(items:readonly CatalogComponent[],prefs:BrandPreferences):CatalogComponent[]{
 return items.filter(c=>componentAllowed(c,prefs)).sort((a,b)=>preferenceRank(a,prefs)-preferenceRank(b,prefs));
}
// A future pairer must still apply vehicle/load-specific compatibility before recommending.
export function recommendationCandidates(items:readonly CatalogComponent[],prefs:BrandPreferences,compatible:(c:CatalogComponent)=>boolean):CatalogComponent[]{
 return filterCatalogComponents(items,prefs).filter(c=>c.readiness.recommendable&&compatible(c));
}
