/**
 * AWG geometry. The bare diameter is the ASTM B258 solid-round equivalent:
 *   d(n) = 0.127 mm × 92^((36 − n) / 39),  with 1/0 = n 0.
 * It is NOT the jacket outside diameter, and it says nothing about ampacity.
 * Jacket OD and bend radius come only from a manufacturer datasheet; until
 * then a cable is drawn with an illustrative jacket and stays preview-only.
 */
export const AWG_SIZES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] as const;
export type Awg = (typeof AWG_SIZES)[number];

export const awgBareDiameterMm = (n: number) => 0.127 * Math.pow(92, (36 - n) / 39);
export const awgAreaMm2 = (n: number) => Math.PI * (awgBareDiameterMm(n) / 2) ** 2;
export const awgLabel = (n: number) => (n === 0 ? '1/0 AWG' : `${n} AWG`);

/**
 * Preview-only jacket for drawing a cable when no datasheet OD is recorded.
 * Deliberately labelled illustrative; never written to jacket_od_mm.
 */
export const illustrativeJacketOdMm = (n: number) => +(awgBareDiameterMm(n) * 1.35 + 1.2).toFixed(2);
