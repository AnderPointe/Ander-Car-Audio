import { ALLOWED_VERIFICATION_METHODS, BRAND_CATEGORIES, BRAND_TIERS, type AudioBrand, type BrandCategory, type FieldProvenance, type FieldSourceEvidence, type SpecScalar, type VerifiedField } from './brandTypes';
export { ALLOWED_VERIFICATION_METHODS };
export interface BrandDirectoryIssue {brandId:string;code:string;message:string}
export const normalizeBrandKey = (s:string) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export function safeEvidenceUrl(raw:unknown): URL|null {
 if(typeof raw!=='string'||!raw||raw!==raw.trim()||/[\u0000-\u0020\u007f\\]/.test(raw)) return null;
 try { const u=new URL(raw); return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!!u.hostname?u:null; } catch {return null;}
}
export function isRealIsoCalendarDate(raw:unknown): raw is string {
 if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(raw))return false;
 const t=Date.parse(raw+'T00:00:00.000Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===raw;
}
// Exact reviewed hostnames only. A subdomain must be individually allowlisted.
const host=(s:string)=>s.toLowerCase().replace(/\.$/,'');
export function isAllowedHost(candidate:string,official:string,approved:readonly string[]=[]):boolean{
 return [official,...approved].some(h=>host(h)===host(candidate));
}
export function validateBrandDirectory(brands:readonly AudioBrand[]):BrandDirectoryIssue[]{
 const out:BrandDirectoryIssue[]=[];const ids=new Set<string>();const keys=new Map<string,string>();
 for(const b of brands){
  const issue=(code:string,message:string)=>out.push({brandId:b.id,code,message});
  if(!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(b.id)||ids.has(b.id)) issue('DUPLICATE_OR_INVALID_ID','Duplicate or invalid ID');
  ids.add(b.id);
  for(const raw of [b.id,b.name,...b.aliases]){const k=normalizeBrandKey(raw);const owner=keys.get(k);if(!k||(owner&&owner!==b.id))issue('ALIAS_CONFLICT','Conflicting or empty identifier: '+raw);keys.set(k,b.id);}
  if(!b.categories.length||new Set(b.categories).size!==b.categories.length||b.categories.some(c=>!BRAND_CATEGORIES.includes(c)))issue('INVALID_CATEGORIES','Invalid or duplicate categories');
  if(!BRAND_TIERS.includes(b.tier))issue('INVALID_TIER','Invalid editorial tier');
  if(b.officialWebsite!==null&&!safeEvidenceUrl(b.officialWebsite))issue('INVALID_URL','Invalid official URL');
  if(b.identityStatus==='pending_review'){if(b.verifiedAt!==null||b.sources.length)issue('INVALID_PENDING_METADATA','Pending records cannot claim audited evidence');continue;}
  if(b.identityStatus!=='verified'){issue('INVALID_STATUS','Unknown identity status');continue;}
  const root=safeEvidenceUrl(b.officialWebsite);
  if(!root||!isRealIsoCalendarDate(b.verifiedAt)){issue('UNSUPPORTED_VERIFIED_STATUS','Verified identity needs an official URL and a real audit date');continue;}
  const reviewed=[...(b.approvedSourceHostnames??[]),...(b.approvedDistributorHostnames??[])];
  const covered=new Set<BrandCategory>();
  for(const s of b.sources){
   const u=safeEvidenceUrl(s.url), c=safeEvidenceUrl(s.categoryPageUrl);
   if(!u||!c||!isAllowedHost(u.hostname,root.hostname,reviewed)||!isAllowedHost(c.hostname,root.hostname,reviewed)){issue('DOMAIN_MISMATCH','Invalid, credentialed or unreviewed evidence hostname');continue;}
   if(!isRealIsoCalendarDate(s.checkedAt)||s.checkedAt>b.verifiedAt||!(ALLOWED_VERIFICATION_METHODS as readonly string[]).includes(s.method)){issue('INVALID_AUDIT','Invalid audit date or method');continue;}
   if(!Array.isArray(s.categoriesCovered)||!s.categoriesCovered.length||s.categoriesCovered.some(k=>!b.categories.includes(k))){issue('MISSING_CATEGORY_EVIDENCE','Explicit valid category coverage required');continue;}
   s.categoriesCovered.forEach(k=>covered.add(k));
  }
  for(const k of b.categories)if(!covered.has(k))issue('MISSING_CATEGORY_EVIDENCE','Missing evidence for '+k);
 }
 return out;
}
const isScalar=(v:unknown):v is SpecScalar=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v));
export function verifiedField<T extends SpecScalar>(value:T|null|undefined,provenance:FieldProvenance,meta?:{sourceUrl?:string;evidence?:FieldSourceEvidence;approvedHostnames?:readonly string[];notes?:string;conflictingValues?:readonly {value:T;sourceUrl:string}[]}):VerifiedField<T>{
 const allowed=['manufacturer_spec','retailer_listed','user_measured','estimated','conflicting','unknown'];
 if(!allowed.includes(provenance))throw Error('Invalid field provenance');
 if(meta?.sourceUrl!==undefined&&!safeEvidenceUrl(meta.sourceUrl))throw Error('Invalid evidence URL');
 const conflicts=meta?.conflictingValues;
 if(conflicts?.some(c=>!isScalar(c.value)||!safeEvidenceUrl(c.sourceUrl)))throw Error('Invalid original conflicting evidence');
 if(provenance==='conflicting'){
  if(!conflicts||conflicts.length<2||new Set(conflicts.map(c=>JSON.stringify(c.value))).size<2)throw Error('Conflicts must preserve at least two distinct original values');
  return {value:isScalar(value)?value:null,provenance,sourceUrl:meta?.sourceUrl,notes:meta?.notes,conflictingValues:conflicts};
 }
 if(!isScalar(value)||provenance==='unknown')return {value:null,provenance:'unknown',notes:meta?.notes,conflictingValues:conflicts};
 if(provenance==='manufacturer_spec'||provenance==='retailer_listed'){
  const ev=meta?.evidence,u=safeEvidenceUrl(ev?.url);
  if(!ev||!u||!isRealIsoCalendarDate(ev.checkedAt)||ev.method!==(provenance==='manufacturer_spec'?'official_datasheet_audit':'retailer_page_audit')||!meta?.approvedHostnames?.some(h=>host(h)===host(u.hostname))||(meta.sourceUrl!==undefined&&safeEvidenceUrl(meta.sourceUrl)?.href!==u.href))throw Error('Field requires reviewed source, matching audit method and date');
  return {value,provenance,sourceUrl:u.href,evidence:ev,notes:meta.notes,conflictingValues:conflicts};
 }
 return {value,provenance,sourceUrl:meta?.sourceUrl,notes:meta?.notes,conflictingValues:conflicts};
}
