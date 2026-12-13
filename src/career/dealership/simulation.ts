/**
 * Adapted from ZeyTrack/Car-Dealer-Simulation (MIT, Copyright 2024 ZeyTrack).
 * Pinned source and full license: vendor/car-dealer-simulation/.
 * This is a standalone, deterministic gameplay model, not real business advice.
 */
export type DealerOptions = Readonly<{ days: number; seed: number; reviewPeriod: number }>;
export const DEFAULT_OPTIONS: DealerOptions = { days: 30, seed: 42, reviewPeriod: 3 };
export const DEALER_RULES = Object.freeze({
  maxInventory: 10, maxShowroom: 5, initialInventory: 3, initialShowroom: 4,
  initialOrder: 5, initialArrivalDay: 2, marginPerSale: 10000,
  holdingCostPerVehicleDay: 1000, orderCost: 20000,
});
export const EXPECTED_DEMAND = 1.36;
export const EXPECTED_LEAD_TIME = 1.85;
type Order = { quantity: number; arrivalDay: number };
export type DealerDay = {
  day: number; openingInventory: number; openingShowroom: number;
  arrivals: number; demand: number; sold: number; shortage: number;
  inventory: number; showroom: number; ordered: number; leadTime: number | null;
  outstanding: number; salesMargin: number; holdingCost: number; orderingCost: number;
  netProfit: number; cumulativeProfit: number;
};
export type DealerResult = {
  options: DealerOptions; days: DealerDay[];
  totalDemand: number; totalSold: number; totalShortage: number; shortageDays: number;
  totalProfit: number; averageProfit: number; averageInventory: number; averageShowroom: number;
  averageDemand: number; averageLeadTime: number | null; fillRate: number | null;
};
function validate(options: DealerOptions) {
  if (!Number.isInteger(options.days) || options.days < 1 || options.days > 3650 ||
      !Number.isInteger(options.seed) || options.seed < 0 || options.seed > 0xffffffff ||
      !Number.isInteger(options.reviewPeriod) || options.reviewPeriod < 1 || options.reviewPeriod > 10) {
    throw new RangeError('Days must be 1–3650, seed 0–4294967295, and review period 1–10 days.');
  }
}
function uniform(value: number) {
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random sample must be in [0, 1).');
  return value;
}
export function demandFor(value: number) {
  const x = uniform(value);
  return x < .20 ? 0 : x < .54 ? 1 : x < .90 ? 2 : 3;
}
export function leadTimeFor(value: number) {
  const x = uniform(value);
  return x < .40 ? 1 : x < .75 ? 2 : 3;
}
// Explicit, reproducible 32-bit PRNG; separate streams keep demand comparable across policies.
function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function simulateDealership(options: DealerOptions = DEFAULT_OPTIONS): DealerResult {
  validate(options);
  const r = DEALER_RULES;
  const capacity = r.maxInventory + r.maxShowroom;
  const demandRandom = rng(options.seed);
  const leadRandom = rng(options.seed ^ 0x9e3779b9);
  let stock = r.initialInventory + r.initialShowroom;
  let showroom: number = r.initialShowroom;
  let pending: Order[] = [{ quantity: r.initialOrder, arrivalDay: r.initialArrivalDay }];
  let totalProfit = 0;
  const days: DealerDay[] = [];
  for (let day = 1; day <= options.days; day++) {
    const openingShowroom = showroom, openingInventory = stock - showroom;
    const arrivals = pending.filter(o => o.arrivalDay === day).reduce((n, o) => n + o.quantity, 0);
    pending = pending.filter(o => o.arrivalDay > day);
    stock += arrivals;
    // Existing inventory may replenish the showroom at any time; all available cars are saleable.
    const demand = demandFor(demandRandom());
    const leadSample = leadTimeFor(leadRandom()); // one sample per day, including non-review days
    const sold = Math.min(stock, demand);
    const shortage = demand - sold; // lost sale, not an unbounded backlog
    stock -= sold;
    showroom = Math.min(stock, r.maxShowroom);
    const inventory = stock - showroom;
    let ordered = 0;
    let leadTime: number | null = null;
    if (day % options.reviewPeriod === 0) {
      const outstanding = pending.reduce((n, o) => n + o.quantity, 0);
      ordered = Math.max(0, capacity - stock - outstanding);
      if (ordered > 0) {
        leadTime = leadSample;
        pending.push({ quantity: ordered, arrivalDay: day + leadTime });
      }
    }
    const outstanding = pending.reduce((n, o) => n + o.quantity, 0);
    const salesMargin = sold * r.marginPerSale;
    const holdingCost = stock * r.holdingCostPerVehicleDay;
    const orderingCost = ordered > 0 ? r.orderCost : 0;
    const netProfit = salesMargin - holdingCost - orderingCost;
    totalProfit += netProfit;
    days.push({ day, openingInventory, openingShowroom, arrivals, demand, sold, shortage, inventory, showroom,
      ordered, leadTime, outstanding, salesMargin, holdingCost, orderingCost, netProfit, cumulativeProfit: totalProfit });
  }
  const sum = (key: 'demand'|'sold'|'shortage'|'inventory'|'showroom') => days.reduce((n, d) => n + d[key], 0);
  const totalDemand = sum('demand'), totalSold = sum('sold');
  const leads = days.flatMap(d => d.leadTime === null ? [] : [d.leadTime]);
  return { options: { ...options }, days, totalDemand, totalSold, totalShortage: sum('shortage'),
    shortageDays: days.filter(d => d.shortage > 0).length, totalProfit, averageProfit: totalProfit / options.days,
    averageInventory: sum('inventory') / options.days, averageShowroom: sum('showroom') / options.days,
    averageDemand: totalDemand / options.days,
    averageLeadTime: leads.length ? leads.reduce((n, x) => n + x, 0) / leads.length : null,
    fillRate: totalDemand ? totalSold / totalDemand : null };
}
/** Same demand tape across policies. This is a one-seed scenario comparison, not a universal optimum. */
export function compareReviewPeriods(options: DealerOptions = DEFAULT_OPTIONS) {
  validate(options);
  return Array.from({ length: 10 }, (_, i) => {
    const period = i + 1;
    const result = simulateDealership({ ...options, reviewPeriod: period });
    return { period, totalProfit: result.totalProfit, shortageDays: result.shortageDays, totalSold: result.totalSold };
  }).sort((a,b) => b.totalProfit - a.totalProfit || a.shortageDays - b.shortageDays || a.period - b.period);
}
