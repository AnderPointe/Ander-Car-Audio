/**
 * Sprint 2B starter catalog — 20 exact SKUs.
 *
 * Values are copied in the units each source PUBLISHES (inches, lb, ft³)
 * and converted by convert.ts, so every number can be checked against
 * its source. Nothing here is estimated: a value that was not published
 * is null and appears in the record's computed missing-fields list.
 *
 * evidence:
 *   page_fetched   — the source page was opened and read on `at`
 *   search_snippet — seen only in a search-engine excerpt of the page; re-fetch before relying on it
 */
export const RESEARCHED_AT = '2026-11-27';

export type Evidence = 'page_fetched' | 'search_snippet';
export type SourceType = 'manufacturer' | 'authorized_retailer' | 'retailer';

export interface Sourced {
  url: string;
  type: SourceType;
  evidence: Evidence;
  at: string;
}

/**
 * resolved    — sources disagree; the authoritative value (manufacturer table, or the conservative one) is used
 * unresolved  — the authoritative source contradicts itself or no authoritative source exists; blocks auto-recommendation
 * info        — context that is not a spec disagreement
 */
export interface Conflict {
  text: string;
  status: 'resolved' | 'unresolved' | 'info';
}
const resolved = (text: string): Conflict => ({ text, status: 'resolved' });
const unresolved = (text: string): Conflict => ({ text, status: 'unresolved' });
const info = (text: string): Conflict => ({ text, status: 'info' });

export interface PriceObs extends Sourced {
  usd: number | null;
  retailer: string;
  /** What one price buys. */
  per: 'each' | 'pair' | 'foot' | 'package';
}

export interface TS {
  re?: number; fs?: number; vasL?: number; qes?: number; qms?: number; qts?: number; xmaxMm?: number; sensDb?: number;
}

interface Base {
  id: string;
  brand: string;
  model: string;
  sku: string | null;
  /** Who publishes the SKU: the manufacturer, or only a retailer. */
  skuSource: 'manufacturer' | 'retailer' | null;
  tier: 'budget' | 'mid_sql' | 'sq' | null;
  spec: Sourced;
  price: PriceObs;
  availability: string | null;
  dimsIn?: { l: number; w: number; h: number } | null;
  dimsMm?: { l: number; w: number; h: number } | null;
  weightLb?: number | null;
  weightKg?: number | null;
  conflicts: Conflict[];
  notes?: string;
}

export interface SubwooferSrc extends Base {
  category: 'subwoofer';
  coils: 1 | 2 | 4;
  ohmsPerCoil: number;
  rmsW: number;
  peakW: number | null;
  displacementFt3: number | null;
  mountDepthIn: number | null;
  cutoutIn: number | null;
  outsideDiaIn: number | null;
  ts: TS;
}

export interface AmpSrc extends Base {
  category: 'amp_mono' | 'amp_multi';
  channels: number;
  /** Load (ohms) → RMS watts, per channel for multi-channel amps. */
  ratingsW: Record<string, number>;
  bridgedW?: { ohms: number; watts: number; channels: number } | null;
  vMin: number | null;
  vMax: number | null;
  fuseA: number | null;
  maxCurrentA: number | null;
  inputAwg: string | null;
  efficiencyPct: number | null;
  /** Upper end of the manufacturer's stated output-impedance range, when one is stated. */
  maxStatedOhms?: number | null;
}

export interface SpeakerSrc extends Base {
  category: 'speaker';
  sizeIn: number;
  rmsW: number;
  peakW: number | null;
  ohms: number;
  mountDepthIn: number | null;
  cutoutIn: number | null;
  outsideDiaIn: number | null;
  ts: TS;
}

export interface BatterySrc extends Base {
  category: 'battery';
  chemistry: 'AGM' | 'LiFePO4' | 'LTO' | 'flooded';
  ah: number;
  cca: number | null;
  maxChargeV: number | null;
  bciGroup: string | null;
}

export interface AlternatorSrc extends Base {
  category: 'alternator';
  ratedA: number;
  idleA: number | null;
  fitmentClaim: string;
  /** Whether the source explicitly names the 2018 Expedition 3.5L. */
  expeditionNamed: boolean;
}

export interface WireSrc extends Base {
  category: 'wiring';
  awg: '4' | '1/0' | '2/0';
  conductor: 'OFC' | 'tinned_OFC';
  outsideDiaMm: number | null;
  /** The engine's ampacity table assumes 105 °C insulation. */
  insulationTempC: number | null;
}

export interface ElectronicsSrc extends Base {
  category: 'dsp' | 'head_unit' | 'distribution';
  currentDrawA: number | null;
  fuseA: number | null;
  extra: Record<string, string | number>;
}

export type SourceComponent = SubwooferSrc | AmpSrc | SpeakerSrc | BatterySrc | AlternatorSrc | WireSrc | ElectronicsSrc;

const F = (url: string, type: SourceType = 'manufacturer'): Sourced => ({ url, type, evidence: 'page_fetched', at: RESEARCHED_AT });
const S = (url: string, type: SourceType = 'authorized_retailer'): Sourced => ({ url, type, evidence: 'search_snippet', at: RESEARCHED_AT });
const P = (usd: number | null, retailer: string, src: Sourced, per: PriceObs['per'] = 'each'): PriceObs => ({ ...src, usd, retailer, per });

export const SOURCE_CATALOG: SourceComponent[] = [
  // ---------------------------------------------------------------- subwoofers
  {
    id: 'sundown-sa12-v3-d2', category: 'subwoofer', brand: 'Sundown Audio', model: 'SA-12 v.3 D2', sku: 'SAV312D2', skuSource: 'retailer', tier: 'mid_sql',
    coils: 2, ohmsPerCoil: 2, rmsW: 1500, peakW: 3000, displacementFt3: 0.18, mountDepthIn: 8.4, cutoutIn: 11.2, outsideDiaIn: 12.84,
    ts: { re: 3.4, fs: 35, vasL: 22.188, qes: 0.525, qms: 2.308, qts: 0.428, xmaxMm: 22, sensDb: 84.5 },
    spec: F('https://sundownaudio.com/products/sa-series-v-3-12-subwoofer'),
    price: P(359.99, 'Sundown Audio (sale; regular $449.99)', F('https://sundownaudio.com/products/sa-series-v-3-12-subwoofer')),
    availability: null, weightLb: null,
    conflicts: [],
    notes: 'SKU "SAV312D2" as listed by Sonic Electronix (authorized dealer); not shown on the manufacturer page.',
  },
  {
    id: 'sundown-u12-v2-d2', category: 'subwoofer', brand: 'Sundown Audio', model: 'U-12 v.2 D2', sku: 'SW-UV212D2', skuSource: 'retailer', tier: 'mid_sql',
    coils: 2, ohmsPerCoil: 2, rmsW: 2000, peakW: 4000, displacementFt3: 0.19, mountDepthIn: 8.43, cutoutIn: 11.2, outsideDiaIn: 12.84,
    ts: { re: 3.84, fs: 41.3, vasL: 14.76, qes: 0.48, qms: 4.74, qts: 0.44, xmaxMm: 30, sensDb: 88.3 },
    spec: F('https://sundownaudio.com/products/sundown-audio-u-series-v2-12-1750w-car-audio-subwoofer-sub-u10-v-2'),
    price: P(463.99, 'Sundown Audio (sale; regular $579.99)', F('https://sundownaudio.com/products/sundown-audio-u-series-v2-12-1750w-car-audio-subwoofer-sub-u10-v-2')),
    availability: null, weightLb: null,
    conflicts: [unresolved('Manufacturer page title/meta say 1750 W; its spec table says 2000 W RMS. Table value used.'), resolved('Retailers list displacement 0.21 ft³; manufacturer table says 0.19 ft³.')],
  },
  {
    id: 'sundown-x12-v3-d2', category: 'subwoofer', brand: 'Sundown Audio', model: 'X-12 v.3 D2', sku: 'SW-XV312D2', skuSource: 'retailer', tier: 'mid_sql',
    coils: 2, ohmsPerCoil: 2, rmsW: 2500, peakW: 5000, displacementFt3: 0.23, mountDepthIn: 9.67, cutoutIn: 11.09, outsideDiaIn: 12.68,
    ts: { re: 3.25, fs: 36.06, vasL: 15.75, qes: 0.54, qms: 4.82, qts: 0.49, xmaxMm: 30, sensDb: 86.97 },
    spec: F('https://sundownaudio.com/products/sundown-audio-x-series-12-2000w-x-12-car-audio-subwoofer-sub-x12'),
    price: P(591.99, 'Sundown Audio (sale; regular $739.99)', F('https://sundownaudio.com/products/sundown-audio-x-series-12-2000w-x-12-car-audio-subwoofer-sub-x12')),
    availability: null, weightLb: null,
    conflicts: [
      unresolved('Manufacturer page title says 2000 W; its spec table says 2500 W RMS. Table value used.'),
      resolved('Down4Sound listing: displacement 0.2 ft³, depth 10.4", T/S Re 3.2 / Fs 37.2. Manufacturer table values used.'),
    ],
  },
  // ---------------------------------------------------------------- monoblocks
  {
    id: 'sundown-sia-2500d', category: 'amp_mono', brand: 'Sundown Audio', model: 'SIA-2500D', sku: 'A-SIA2500', skuSource: 'retailer', tier: 'budget', channels: 1,
    ratingsW: { '1': 2500, '2': 2500, '4': 2000 }, vMin: 10.5, vMax: 15.5, fuseA: 220, maxCurrentA: null, inputAwg: '1/0', efficiencyPct: null,
    dimsIn: { l: 7.28, w: 7.28, h: 2.44 }, weightLb: null,
    spec: F('https://sundownaudio.com/products/sundown-audio-sia-2500d-smart-2500w-wide-range-car-audio-class-d-amplifier-amp'),
    price: P(343.99, 'Sundown Audio (sale; regular $429.99)', F('https://sundownaudio.com/products/sundown-audio-sia-2500d-smart-2500w-wide-range-car-audio-class-d-amplifier-amp')),
    availability: null,
    conflicts: [resolved('Retailers list 7.25" × 7.25" × 2.45"; manufacturer page 7.28" × 7.28" × 2.44".'), info('Minimum impedance not stated; 1 Ω is the lowest rated load.')],
  },
  {
    id: 'd4s-jp33-black', category: 'amp_mono', brand: 'Down4Sound', model: 'JP33 (Black)', sku: null, skuSource: null, tier: 'mid_sql', channels: 1,
    ratingsW: { '1': 3300, '2': 2300, '4': 1200 }, vMin: 9, vMax: 16, fuseA: 350, maxCurrentA: null, inputAwg: '1/0', efficiencyPct: null,
    dimsIn: { l: 13.8, w: 9.37, h: 2.63 }, weightLb: null,
    spec: F('https://www.down4soundshop.com/down4sound-jp33-black-3300w-rms-amplifier/'),
    price: P(599.99, 'LibertyBass (authorized)', S('https://libertybassshop.com/products/down4sound-jp33-3300w-rms-amplifier')),
    availability: null,
    conflicts: [resolved('Manufacturer page: "operable down to half an ohm", but ratings stop at 1 Ω; engine uses 1 Ω as the minimum.'), resolved('Some retailers list length 13.38"; manufacturer page 13.8".')],
    notes: '350 A total = 175 A per positive input (2 × 1/0 inputs). Price not shown on the fetched manufacturer page.',
  },
  {
    id: 'taramps-smart-3', category: 'amp_mono', brand: 'Taramps', model: 'SMART 3', sku: 'SMART3', skuSource: 'manufacturer', tier: 'budget', channels: 1,
    ratingsW: { '1': 3000, '2': 3000, '4': 2000 }, vMin: 9, vMax: 16, fuseA: null, maxCurrentA: 300, inputAwg: null, efficiencyPct: 79,
    dimsMm: { l: 238, w: 228, h: 70 }, weightKg: 2.6,
    spec: F('https://taramps.com.br/en/?p=8257'),
    price: P(354.99, 'Zoro', S('https://www.zoro.com/taramps-taramps-smart3-3000w-1-2-4-ohm-smart-rms-mono-amplifier-smart3/i/G404028652/', 'retailer')),
    availability: null,
    maxStatedOhms: 2,
    conflicts: [
      info('Ratings are at 12.6 V (most US brands rate at 14.4 V).'),
      resolved('Zoro lists 228 × 70 × 419 mm; manufacturer says 228 × 70 × 238 mm.'),
      unresolved('Manufacturer states output impedance "1 ~ 2 ohms" yet also lists "4 Ohms: 2000W RMS"; 4 Ω operation is not explicitly supported (re-checked 2026-11-27).'),
    ],
    notes: 'Manufacturer: max music consumption 150 A; max sine 300 A; output impedance 1–2 Ω.',
  },
  // ---------------------------------------------------------------- 4-channel
  {
    id: 'd4s-jp454-black', category: 'amp_multi', brand: 'Down4Sound', model: 'JP454 (Black)', sku: 'JP454-BK', skuSource: 'manufacturer', tier: 'mid_sql', channels: 4,
    ratingsW: { '2': 888, '4': 454 }, bridgedW: { ohms: 4, watts: 1645, channels: 2 }, vMin: 9, vMax: 15.5, fuseA: null, maxCurrentA: null, inputAwg: null, efficiencyPct: null,
    dimsIn: { l: 15.74, w: 9.37, h: 2.71 }, weightLb: null,
    spec: F('https://www.down4soundshop.com/down4sound-jp454-black-4000w-rms-4-channel-amplifier/'),
    price: P(null, 'Down4Sound', F('https://www.down4soundshop.com/down4sound-jp454-black-4000w-rms-4-channel-amplifier/')),
    availability: null,
    conflicts: [resolved('Title says 4000 W RMS; listed ratings total 3552 W (888 × 4 @ 2 Ω).'), unresolved('Inputs listed as "4 - 0 gauge" without saying power or ground; left unset.')],
  },
  {
    id: 'sundown-salt-200-4', category: 'amp_multi', brand: 'Sundown Audio', model: 'SALT-200.4', sku: 'SALT-200.4', skuSource: 'manufacturer', tier: 'sq', channels: 4,
    ratingsW: { '2': 325, '4': 200 }, bridgedW: { ohms: 4, watts: 700, channels: 2 }, vMin: 9, vMax: 15.5, fuseA: 120, maxCurrentA: null, inputAwg: '4', efficiencyPct: null,
    dimsIn: { l: 11.82, w: 6.85, h: 2.66 }, weightLb: null,
    spec: F('https://sundownaudio.com/products/sundown-audio-salt-200-4-car-audio-4-channel-4x200-amplifier-amp'),
    price: P(671.99, 'Sundown Audio (sale; regular $839.99)', F('https://sundownaudio.com/products/sundown-audio-salt-200-4-car-audio-4-channel-4x200-amplifier-amp')),
    availability: null,
    conflicts: [
      info('Manufacturer lists "Fuse Rating 120A" without calling it a recommendation.'),
      unresolved('Feature bullets say "200 x 4 @ 4 ohms RMS bridged" / "700 x 2 @ 4 ohms"; spec table says 200 W × 4 per channel and 700 W × 2 bridged. Table used (re-checked 2026-11-27).'),
    ],
  },
  // ---------------------------------------------------------------- batteries
  {
    id: 'xspower-d3400', category: 'battery', brand: 'XS Power', model: 'D3400', sku: 'D3400', skuSource: 'manufacturer', tier: 'mid_sql',
    chemistry: 'AGM', ah: 80, cca: 1012, maxChargeV: null, bciGroup: '34',
    dimsIn: { l: 10.24, w: 6.89, h: 7.16 }, weightLb: 49.97,
    spec: F('https://4xspower.com/products/d3400'),
    price: P(349.99, 'XS Power (sale; regular $419.99)', F('https://4xspower.com/products/d3400')),
    availability: null,
    conflicts: [resolved('Some retailers list 65 Ah or 67 Ah; manufacturer page says 80 Ah. "Max Amps 3,300" is a burst figure, not continuous discharge capacity.'), info('Sonic Electronix marks D3400 as replaced by A3400; manufacturer page does not.')],
  },
  {
    id: 'limitless-retro-pro-56', category: 'battery', brand: 'Limitless Lithium', model: 'Retro Pro 56', sku: 'RP24-56AH', skuSource: 'retailer', tier: 'mid_sql',
    chemistry: 'LiFePO4', ah: 56, cca: null, maxChargeV: 14.8, bciGroup: '24',
    dimsIn: null, weightLb: 21,
    spec: S('https://www.soundoftristate.com/limitless-lithium-retro-pro-56ah-battery'),
    price: P(1339.0, 'Sound of Tristate', S('https://www.soundoftristate.com/limitless-lithium-retro-pro-56ah-battery')),
    availability: null,
    conflicts: [resolved('Sonic Electronix lists 2100 CCA; not confirmed from the manufacturer.')],
    notes: 'Charge window 13.6–14.8 V, float 14.2 V. Weight 21 lb per Woofers Etc. Dimensions were not in any source read.',
  },
  // ---------------------------------------------------------------- alternators
  {
    id: 'mechman-e-320-ford-35', category: 'alternator', brand: 'Mechman', model: 'E-Series 320 A (Ford 3.5L V6)', sku: '11630320', skuSource: 'retailer', tier: 'mid_sql',
    ratedA: 320, idleA: 200, fitmentClaim: '2011–2021 3.5L Ford V6 (retailer listing)', expeditionNamed: false,
    spec: S('https://www.walmart.com/ip/5283224372', 'retailer'),
    price: P(null, 'Walmart', S('https://www.walmart.com/ip/5283224372', 'retailer')),
    availability: null, dimsIn: null, weightLb: null,
    conflicts: [unresolved('Listing says "200+ amps at engine idle, 320+ at cruising, hot-rated". Not read from mechman.com.')],
    notes: 'Confirm fitment for a 2018 Expedition MAX 3.5L with Mechman by VIN before ordering.',
  },
  {
    id: 'brandx-ford-370', category: 'alternator', brand: 'Brand X', model: '370 A Plug and Play (2010–2020 Ford/Lincoln, 6-rib)', sku: null, skuSource: null, tier: 'mid_sql',
    ratedA: 370, idleA: null, fitmentClaim: '"select Ford and Lincoln applications with 2.7L, 3.5L, 3.7L, 5.0L, 6.7L" — Expedition not named', expeditionNamed: false,
    spec: F('https://audiosellerz.com/products/2010-2020-ford-lincoln-2-7l-3-5l-3-7l-5-0l-6-7l-brand-x-high-output-alternator', 'retailer'),
    price: P(369.0, 'Audio Sellerz (one price shown for all options; sold out)', F('https://audiosellerz.com/products/2010-2020-ford-lincoln-2-7l-3-5l-3-7l-5-0l-6-7l-brand-x-high-output-alternator', 'retailer')),
    availability: 'Sold out; 2–4 week build time',
    dimsIn: null, weightLb: null,
    conflicts: [],
    notes: 'Seller states a Big 3 upgrade is required. Idle output not published.',
  },
  // ---------------------------------------------------------------- wire
  {
    id: 'skyhigh-ofc-4', category: 'wiring', brand: 'Sky High Car Audio', model: '4 Gauge OFC (by the foot)', sku: 'SHCA-OFC4-BTF', skuSource: 'retailer', tier: null,
    awg: '4', conductor: 'OFC', outsideDiaMm: null, insulationTempC: null,
    spec: S('https://customspeakerpods.com/store/install-accessories/kits/power-wire-kits/sky-high-car-audio-ofc-4-gauge-power-wire/', 'retailer'),
    price: P(2.74, 'Sky High Car Audio eBay store', S('https://ebay.com/usr/skyhighcaraudiocable', 'manufacturer'), 'foot'),
    availability: null,
    conflicts: [],
  },
  {
    id: 'skyhigh-ofc-1-0', category: 'wiring', brand: 'Sky High Car Audio', model: '1/0 Gauge OFC (by the foot)', sku: 'SHCA-OFC0-BTF', skuSource: 'manufacturer', tier: null,
    awg: '1/0', conductor: 'OFC', outsideDiaMm: 16, insulationTempC: null,
    spec: F('https://skyhighcaraudio.com/shca-1-0-g-ofc-wire'),
    price: P(7.88, 'Sky High Car Audio (was $8.29)', F('https://skyhighcaraudio.com/shca-1-0-g-ofc-wire'), 'foot'),
    availability: 'In stock (page metadata)',
    conflicts: [],
    notes: 'Oversized true AWG 1/0, full OFC, PVC/PU jacket. Jacket temperature rating not published.',
  },
  {
    id: 'skyhigh-ofc-2-0-xl', category: 'wiring', brand: 'Sky High Car Audio', model: 'OFC 2/0 XL Gauge (by the foot)', sku: 'SHCA-OFC00-BTF', skuSource: 'manufacturer', tier: null,
    awg: '2/0', conductor: 'OFC', outsideDiaMm: null, insulationTempC: null,
    spec: S('https://skyhighcaraudio.com/sky-high-car-audio-ofc-2-0-xl-gauge-by-the-foot/', 'manufacturer'),
    price: P(11.4, 'Sky High Car Audio (was $12.00)', F('https://skyhighcaraudio.com/shca-1-0-g-ofc-wire'), 'foot'),
    availability: null,
    conflicts: [],
    notes: 'Name and price read from the related-products list on the 1/0 page; product page not opened.',
  },
  // ---------------------------------------------------------------- speakers
  {
    id: 'ds18-pro-x6-4bm', category: 'speaker', brand: 'DS18', model: 'PRO-X6.4BM', sku: 'PRO-X6.4BM', skuSource: 'manufacturer', tier: 'budget',
    sizeIn: 6.5, rmsW: 250, peakW: 500, ohms: 4, mountDepthIn: 2.58, cutoutIn: 5.7, outsideDiaIn: 6.57, ts: {},
    spec: F('https://ds18.com/products/pro-x6-4bm-2pk-oemadapt6-5'),
    price: P(null, 'DS18 (only a $118.95 bundle with OEM adapters is priced)', F('https://ds18.com/products/pro-x6-4bm-2pk-oemadapt6-5')),
    availability: null, weightLb: null,
    conflicts: [unresolved('Sensitivity: spec table 95 dB, overview 96 dB, Sonic Electronix 94 dB.'), info('5.14 lb weight not stated as per speaker or per package; left unset.')],
    notes: 'Pro-audio midrange with bullet tweeter; sold individually.',
  },
  {
    id: 'hertz-mpk-165-3-pro', category: 'speaker', brand: 'Hertz', model: 'Mille Pro MPK 165.3 PRO', sku: 'MPK165.3', skuSource: 'retailer', tier: 'sq',
    sizeIn: 6.5, rmsW: 110, peakW: 220, ohms: 4, mountDepthIn: 2.48, cutoutIn: 5.5, outsideDiaIn: null,
    ts: { re: 3.1, fs: 70, vasL: 9.5, qes: 0.67, qms: 4.6, qts: 0.58, sensDb: 93 },
    spec: S('https://au.hertz-audio.com/product/car-audio-speakers-system-mille-pro-mpk165-3/', 'manufacturer'),
    price: P(599.99, 'Abt (pair)', S('https://www.abt.com/Hertz-Mille-MPK-165.3-PRO-2-Way-Speaker-System-Pair-MPK165.3/p/96917.html'), 'pair'),
    availability: null, weightLb: null,
    conflicts: [unresolved('Mounting depth: 2.48" (Woofers Etc / Hertz drawing "D" 63 mm) vs 2-1/2" top-mount (retailers).'), unresolved('Cutout 5-1/2" (retailers) vs Hertz drawing "B" 141 mm (5.55").'), info('Manufacturer page redirected to hertz-audio.com home during verification.')],
    notes: '2-way component set (pair): 2 woofers, 2 tweeters, 2 crossovers.',
  },
  // ---------------------------------------------------------------- head unit, DSP, distribution
  {
    id: 'kenwood-dmx958xr', category: 'head_unit', brand: 'Kenwood', model: 'Excelon DMX958XR', sku: 'DMX958XR', skuSource: 'manufacturer', tier: 'sq',
    currentDrawA: null, fuseA: null, dimsMm: { l: 85, w: 178, h: 100 }, weightKg: 1.5,
    extra: { preouts: '3 × 5.0 V', builtInAmp: '22 W × 4 (full bandwidth, <1% THD); 50 W × 4 max', sleeveMm: '182 × 112 × 85' },
    spec: F('https://www.kenwood.com/usa/car/excelon/dmx958xr/'),
    price: P(999.0, 'World Wide Stereo', S('https://www.worldwidestereo.com/products/kenwood-dmx958xr-excelon-6-8-digital-multimedia-bluetooth-touchscreen-receiver-with-android-auto-apple-car-play-hd-radio')),
    availability: null,
    conflicts: [info('Sonic Electronix showed it out of stock.')],
  },
  {
    id: 'audiocontrol-dm-810', category: 'dsp', brand: 'AudioControl', model: 'DM-810', sku: 'DM-810', skuSource: 'manufacturer', tier: 'sq',
    currentDrawA: 1, fuseA: 3, dimsIn: { l: 5.7, w: 10.5, h: 1.6 }, weightLb: 2.6,
    extra: { inputs: '8 RCA + Toslink/coax', outputs: 10 },
    spec: S('https://www.audiocontrol.com/car-audio/digital-signal-processors/DM-810', 'manufacturer'),
    price: P(829.0, 'AudioControl', S('https://www.audiocontrol.com/car-audio/digital-signal-processors/DM-810', 'manufacturer')),
    availability: null,
    conflicts: [unresolved('Recommended fuse 3 A (manufacturer excerpt) vs 2 A (Sonic Electronix, Sound of Tristate).'), info('Manufacturer page fetch returned a collection listing; values are from the search excerpt.')],
  },
  {
    id: 'smd-double-xl2-alm', category: 'distribution', brand: 'SMD (Steve Meade Designs)', model: 'Double XL2 ANL Fuse Block (aluminum)', sku: 'DOUBLE-XL2-HSFB-ALM', skuSource: 'retailer', tier: null,
    currentDrawA: null, fuseA: null, dimsIn: { l: 6.8, w: 3.765, h: 2 }, weightLb: null,
    extra: { fuseType: 'ANL', positions: 2, ratingPerPosition: '500 A (listing; not a validated continuous rating)', wireGauge: '0 (listing)' },
    spec: S('https://sparkedinnovations.com/products/smd-double-xl2-2-spot-anl-fuse-block-steve-meade-designs'),
    price: P(109.99, 'eBay listing', S('https://www.ebay.com/itm/Steve-Meade-SMD-XL2-2-Slot-ANL-Fuse-Holder-Heavy-Duty-Power-Distribution-Block-/265087392414', 'retailer')),
    availability: null,
    conflicts: [],
  },
];
