import { z } from 'zod';
import { BRAND_CATEGORIES, DEFAULT_BRAND_PREFERENCES, DEFAULT_ENGINEERING_TARGETS } from '@/catalog/brandTypes';
const brandId=z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);
const uniqueIds=(max:number)=>z.array(brandId).max(max).refine(ids=>new Set(ids).size===ids.length,'Duplicate brand IDs');
export const BrandCategorySchema=z.enum(BRAND_CATEGORIES);
export const BrandPreferencesSchema=z.object({
 mode:z.enum(['unrestricted','preferred','exclusive']).default('unrestricted'),
 preferredBrandIds:uniqueIds(64).default([]),
 categoryPreferences:z.partialRecord(BrandCategorySchema,uniqueIds(32)).default({}),
}).default(()=>structuredClone(DEFAULT_BRAND_PREFERENCES));
export const EngineeringTargetsSchema=z.object({
 maxVoltageDropPct:z.number().finite().min(0.5).max(15).default(3),
 minPortAreaSqInPerCuFt:z.number().finite().min(4).max(40).default(12),
 maxPortVelocityMs:z.number().finite().min(5).max(50).default(22),
 minPoleVentClearanceMm:z.number().finite().min(0).max(150).default(25.4),
}).default(()=>({...DEFAULT_ENGINEERING_TARGETS}));
