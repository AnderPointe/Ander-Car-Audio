import { describe,it,expect } from 'vitest';
import { AUDIO_BRANDS } from '../brands';
import { BRAND_CATEGORIES, DEFAULT_BRAND_PREFERENCES } from '../brandTypes';
import type { AudioBrand, BrandPreferences } from '../brandTypes';
import { validateBrandDirectory, verifiedField, safeEvidenceUrl,isRealIsoCalendarDate,isAllowedHost } from '../brandEvidence';
import { brandIdFor, resolveCategoryBrands, findUnresolvedBrandIds, filterCatalogComponents, recommendationCandidates, filterBrands } from '../brandFilters';
import { catalog } from '../catalog';
import { defaultProject } from '@/store/defaults';
import { parseProject } from '@/store/schema';
import { derive } from '@/store/derive';
import { designEnclosure } from '@/engine';
const prefs=(mode:BrandPreferences['mode'],ids:string[]=[]):BrandPreferences=>({mode,preferredBrandIds:ids,categoryPreferences:{}});
const fixture:AudioBrand={...AUDIO_BRANDS[0]!,id:'fixture',name:'Fixture',aliases:[],categories:['subwoofer'],officialWebsite:'https://example.co.uk',identityStatus:'verified',verifiedAt:'2026-12-10',sources:[{url:'https://example.co.uk',categoryPageUrl:'https://example.co.uk/subs',categoriesCovered:['subwoofer'],checkedAt:'2026-12-10',method:'official_domain_and_catalog_audit'}]};
describe('manufacturer directory',()=>{
 it('preserves 61 proposed brands and all 11 categories with no unsupported verification',()=>{expect(AUDIO_BRANDS).toHaveLength(61);expect(new Set(AUDIO_BRANDS.flatMap(b=>b.categories)).size).toBe(BRAND_CATEGORIES.length);expect(AUDIO_BRANDS.every(b=>b.identityStatus==='pending_review'&&b.verifiedAt===null)).toBe(true);expect(validateBrandDirectory(AUDIO_BRANDS)).toEqual([]);});
 it('rejects duplicate ids and aliases',()=>{expect(validateBrandDirectory([fixture,{...fixture}])).not.toEqual([]);expect(validateBrandDirectory([fixture,{...fixture,id:'other'}]).some(x=>x.code==='ALIAS_CONFLICT')).toBe(true);});
 it('resolves canonical catalog identities',()=>{expect(catalog().components).toHaveLength(20);expect(catalog().components.every(c=>!!brandIdFor(c.brand))).toBe(true);expect(brandIdFor('SMD (Steve Meade Designs)')).toBe('smd');});
 it('filters alias, category and tier',()=>{expect(filterBrands(AUDIO_BRANDS,{search:'Digital Designs',category:'subwoofer',tier:'benchmark'}).map(b=>b.id)).toEqual(['dd-audio']);});
});
describe('audited evidence contract (fixture only; no real audit inferred)',()=>{
 it('accepts complete fixture metadata',()=>expect(validateBrandDirectory([fixture])).toEqual([]));
 it('rejects calendar normalization and credentialed URLs',()=>{expect(isRealIsoCalendarDate('2026-02-30')).toBe(false);expect(isRealIsoCalendarDate('2024-02-29')).toBe(true);expect(safeEvidenceUrl('https://user:pass@example.co.uk')).toBeNull();});
 it('requires explicitly reviewed exact hostnames',()=>{expect(isAllowedHost('unrelated.co.uk','example.co.uk')).toBe(false);expect(isAllowedHost('sub.example.co.uk','example.co.uk')).toBe(false);expect(isAllowedHost('docs.example.co.uk','example.co.uk',['docs.example.co.uk'])).toBe(true);});
 it('rejects unrelated sources, empty categories and missing method',()=>{for(const source of [{...fixture.sources[0]!,url:'https://unrelated.co.uk'},{...fixture.sources[0]!,categoriesCovered:[]},{...fixture.sources[0]!,method:'fake'}])expect(validateBrandDirectory([{...fixture,sources:[source] as AudioBrand['sources']}]).length).toBeGreaterThan(0);});
 it('requires approved and audited model evidence for specification provenance',()=>{expect(()=>verifiedField(10,'manufacturer_spec',{sourceUrl:'https://example.co.uk'})).toThrow();expect(verifiedField(10,'manufacturer_spec',{evidence:{url:'https://example.co.uk/spec',checkedAt:'2026-12-10',method:'official_datasheet_audit'},approvedHostnames:['example.co.uk']}).value).toBe(10);expect(verifiedField(NaN,'manufacturer_spec').provenance).toBe('unknown');});
 it('preserves conflicting originals and rejects invalid sources',()=>{const conflicts=[{value:10,sourceUrl:'https://example.co.uk/a'},{value:12,sourceUrl:'https://example.co.uk/b'}];expect(verifiedField(null,'conflicting',{conflictingValues:conflicts}).conflictingValues).toEqual(conflicts);expect(()=>verifiedField(10,'conflicting',{conflictingValues:[conflicts[0]!,{value:12,sourceUrl:'https://x:y@example.co.uk'}]})).toThrow();});
});
describe('preference resolution',()=>{
 it('unrestricted and preferred modes preserve eligible options',()=>{const a=resolveCategoryBrands(AUDIO_BRANDS,'subwoofer',prefs('unrestricted'));const b=resolveCategoryBrands(AUDIO_BRANDS,'subwoofer',prefs('preferred',['sundown-audio']));expect(b.primary.map(x=>x.id)).toEqual(['sundown-audio']);expect(b.primary.length+b.secondary.length).toBe(a.primary.length);});
 it('empty exclusive is empty; existing choices remain in separate bucket',()=>{const r=resolveCategoryBrands(AUDIO_BRANDS,'subwoofer',prefs('exclusive'),['sundown-audio']);expect(r.primary).toEqual([]);expect(r.retainedSelections.map(x=>x.id)).toEqual(['sundown-audio']);});
 it('explicit empty category override takes precedence',()=>{const p=prefs('exclusive',['sundown-audio']);p.categoryPreferences.subwoofer=[];expect(resolveCategoryBrands(AUDIO_BRANDS,'subwoofer',p).primary).toEqual([]);expect(filterCatalogComponents(catalog().components.filter(c=>c.category==='subwoofer'),p)).toEqual([]);});
 it('tracks unresolved ids from all sources and not the UI sentinel',()=>{const p=prefs('preferred',['retired']);p.categoryPreferences.battery=['missing'];expect(findUnresolvedBrandIds(AUDIO_BRANDS,p,['old','__custom_unlisted__'])).toEqual(['old','retired','missing']);});
 it('cannot override catalog recommendation or compatibility gates',()=>{const c=catalog().components;expect(recommendationCandidates(c,prefs('unrestricted'),()=>false)).toEqual([]);expect(recommendationCandidates(c,prefs('unrestricted'),()=>true).every(x=>x.readiness.recommendable)).toBe(true);expect(recommendationCandidates(c,prefs('exclusive'),()=>true)).toEqual([]);});
});
describe('project persistence and safety',()=>{
 it('legacy builds get defaults and round trip preferences and targets',()=>{const {brandPreferences,engineeringTargets,...legacy}=defaultProject();const r=parseProject(legacy);expect(r.ok&&r.project.brandPreferences).toEqual(DEFAULT_BRAND_PREFERENCES);const p=defaultProject();p.brandPreferences=prefs('exclusive',['retired']);p.brandPreferences.categoryPreferences.subwoofer=[];p.engineeringTargets.maxVoltageDropPct=15;const x=parseProject(JSON.parse(JSON.stringify(p)));expect(x.ok&&x.project).toEqual(p);});
 it('rejects duplicate and sentinel IDs, invalid categories and targets',()=>{for(const p of [{...defaultProject(),brandPreferences:prefs('exclusive',['abc','abc'])},{...defaultProject(),brandPreferences:prefs('exclusive',['__custom_unlisted__'])},{...defaultProject(),brandPreferences:{...prefs('exclusive'),categoryPreferences:{bad:['abc']}}},{...defaultProject(),engineeringTargets:{...defaultProject().engineeringTargets,maxVoltageDropPct:16}}])expect(parseProject(p).ok).toBe(false);});
 it('planning preferences do not change hard checks, fusing or wire sizing',()=>{const p=defaultProject();p.sub.wiringKey='parallel|parallel';const enc=designEnclosure(p.enclosure),before=derive(p,enc);p.brandPreferences=prefs('exclusive');p.engineeringTargets={maxVoltageDropPct:15,minPortAreaSqInPerCuFt:4,maxPortVelocityMs:50,minPoleVentClearanceMm:0};const after=derive(p,enc);expect(after.warnings).toEqual(before.warnings);expect(after.mainWire).toEqual(before.mainWire);expect(after.mainFuse).toEqual(before.mainFuse);expect(after.validations[0]!.state).toBe('fail');});
});
