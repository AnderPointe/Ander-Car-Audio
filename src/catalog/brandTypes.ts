/** Editorial manufacturer classifications. These are not equipment ratings. */
export const BRAND_CATEGORIES = ['subwoofer','amp_mono','amp_multi','speaker','dsp','head_unit','alternator','battery','wiring','distribution','battery_accessory'] as const;
export type BrandCategory = typeof BRAND_CATEGORIES[number];
export const BRAND_CATEGORY_LABELS: Record<BrandCategory,string> = {subwoofer:'Subwoofers',amp_mono:'Monoblock amplifiers',amp_multi:'Multi-channel amplifiers',speaker:'Speakers / mids / highs',dsp:'DSP',head_unit:'Head units',alternator:'Alternators',battery:'Batteries / cells',wiring:'Wiring',distribution:'Distribution',battery_accessory:'Battery accessories'};
export const BRAND_TIERS = ['benchmark','enthusiast','mainstream','unclassified'] as const;
export type BrandTier = typeof BRAND_TIERS[number];
export const BRAND_TIER_LABELS: Record<BrandTier,string> = {benchmark:'Benchmark',enthusiast:'Enthusiast / high-value',mainstream:'Mainstream',unclassified:'Unclassified'};
export type BrandPreferenceMode = 'unrestricted'|'preferred'|'exclusive';
export interface BrandPreferences {mode: BrandPreferenceMode; preferredBrandIds: string[]; categoryPreferences: Partial<Record<BrandCategory,string[]>>}
export const DEFAULT_BRAND_PREFERENCES: BrandPreferences = {mode:'unrestricted',preferredBrandIds:[],categoryPreferences:{}};
export interface EngineeringTargets {maxVoltageDropPct:number;minPortAreaSqInPerCuFt:number;maxPortVelocityMs:number;minPoleVentClearanceMm:number}
export const DEFAULT_ENGINEERING_TARGETS: EngineeringTargets = {maxVoltageDropPct:3,minPortAreaSqInPerCuFt:12,maxPortVelocityMs:22,minPoleVentClearanceMm:25.4};
export const ENGINEERING_TARGET_METADATA: Record<keyof EngineeringTargets,{label:string;classification:string;disclaimer:string}> = {
 maxVoltageDropPct:{label:'Main-run voltage drop (%)',classification:'Design target',disclaimer:'Advisory only; existing wire sizing, ampacity and equipment limits remain independent.'},
 minPortAreaSqInPerCuFt:{label:'Port area (in²/ft³)',classification:'Preliminary heuristic',disclaimer:'Not an acoustic or fabrication guarantee.'},
 maxPortVelocityMs:{label:'Port velocity (m/s)',classification:'Preliminary acoustic target',disclaimer:'Stored for future velocity analysis; no velocity is inferred from RMS alone.'},
 minPoleVentClearanceMm:{label:'Pole-vent allowance (mm)',classification:'Preliminary clearance allowance',disclaimer:'Stored for model-specific fitment work; never overrides manufacturer requirements.'}
};
export const ALLOWED_VERIFICATION_METHODS = ['official_domain_and_catalog_audit','official_datasheet_audit'] as const;
export type VerificationMethod = typeof ALLOWED_VERIFICATION_METHODS[number];
export interface BrandSourceEvidence {readonly url:string;readonly categoryPageUrl:string;readonly categoriesCovered:readonly BrandCategory[];readonly checkedAt:string;readonly method:VerificationMethod}
export interface AudioBrand {readonly id:string;readonly name:string;readonly aliases:readonly string[];readonly tier:BrandTier;readonly categories:readonly BrandCategory[];readonly country:string|null;readonly officialWebsite:string|null;readonly approvedSourceHostnames?:readonly string[];readonly approvedDistributorHostnames?:readonly string[];readonly identityStatus:'verified'|'pending_review';readonly verifiedAt:string|null;readonly sources:readonly BrandSourceEvidence[]}
export type FieldProvenance = 'manufacturer_spec'|'retailer_listed'|'user_measured'|'estimated'|'conflicting'|'unknown';
export type SpecScalar = string|number|boolean;
export interface FieldSourceEvidence {readonly url:string;readonly checkedAt:string;readonly method: 'official_datasheet_audit'|'retailer_page_audit'}
export interface VerifiedField<T extends SpecScalar> {readonly value:T|null;readonly provenance:FieldProvenance;readonly sourceUrl?:string;readonly evidence?:FieldSourceEvidence;readonly notes?:string;readonly conflictingValues?:readonly {value:T;sourceUrl:string}[]}
