import { describe, expect, it } from 'vitest';
import { compareReviewPeriods, DEALER_RULES, DEFAULT_OPTIONS, demandFor, leadTimeFor, simulateDealership } from '../simulation';

describe('dealership gameplay simulation', () => {
  it('preserves the upstream demand distribution thresholds', () => {
    expect([0,.1999,.20,.5399,.54,.8999,.90,.9999].map(demandFor)).toEqual([0,0,1,1,2,2,3,3]);
  });
  it('preserves the upstream lead time thresholds', () => {
    expect([0,.3999,.40,.7499,.75,.9999].map(leadTimeFor)).toEqual([1,1,2,2,3,3]);
  });
  it('rejects invalid samples', () => {
    for (const x of [-1,1,NaN,Infinity]) { expect(() => demandFor(x)).toThrow(); expect(() => leadTimeFor(x)).toThrow(); }
  });
  it('is deterministic for the same seed and policy', () => {
    expect(simulateDealership()).toEqual(simulateDealership());
  });
  it('accepts one day and zero seed without NaN', () => {
    const r=simulateDealership({days:1,seed:0,reviewPeriod:3});
    expect(r.days).toHaveLength(1); expect(r.averageLeadTime).toBeNull(); expect(Number.isFinite(r.averageProfit)).toBe(true);
  });
  it('validates bounded input', () => {
    for(const o of [{days:0},{days:3651},{days:1.5},{seed:-1},{seed:4294967296},{seed:NaN},{reviewPeriod:0},{reviewPeriod:11}]) {
      expect(() => simulateDealership({...DEFAULT_OPTIONS,...o})).toThrow();
    }
  });
  it('preserves initial stock and receives initial shipment on day two', () => {
    const r=simulateDealership();
    expect(r.days[0]?.openingInventory).toBe(3); expect(r.days[0]?.openingShowroom).toBe(4);
    expect(r.days[0]?.arrivals).toBe(0); expect(r.days[1]?.arrivals).toBe(5);
  });
  it('conserves stock, respects capacity including outstanding orders, and balances lost sales over many seeds', () => {
    for(let seed=0;seed<50;seed++) for(const reviewPeriod of [1,3,10]) {
      const r=simulateDealership({days:60,seed,reviewPeriod});
      for(const d of r.days) {
        expect(d.inventory+d.showroom).toBe(d.openingInventory+d.openingShowroom+d.arrivals-d.sold);
        expect(d.inventory).toBeGreaterThanOrEqual(0); expect(d.inventory).toBeLessThanOrEqual(10);
        expect(d.showroom).toBeGreaterThanOrEqual(0); expect(d.showroom).toBeLessThanOrEqual(5);
        expect(d.inventory+d.showroom+d.outstanding).toBeLessThanOrEqual(15);
        expect(d.sold+d.shortage).toBe(d.demand); expect(d.shortage).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('receives each placed order exactly once on its scheduled day', () => {
    const r=simulateDealership({days:90,seed:42,reviewPeriod:1});
    for(const d of r.days) {
      const expected=(d.day===2?5:0)+r.days.filter(o=>o.leadTime!==null && o.day+o.leadTime===d.day).reduce((n,o)=>n+o.ordered,0);
      expect(d.arrivals).toBe(expected);
    }
  });
  it('charges margin only on sales, holding on ending stock, fixed ordering fee only on actual orders', () => {
    const r=simulateDealership();
    let total=0;
    for(const d of r.days) {
      expect(d.salesMargin).toBe(d.sold*DEALER_RULES.marginPerSale);
      expect(d.holdingCost).toBe((d.inventory+d.showroom)*DEALER_RULES.holdingCostPerVehicleDay);
      expect(d.orderingCost).toBe(d.ordered>0?DEALER_RULES.orderCost:0);
      expect(d.netProfit).toBe(d.salesMargin-d.holdingCost-d.orderingCost);
      total+=d.netProfit; expect(d.cumulativeProfit).toBe(total);
    }
    expect(r.totalProfit).toBe(total);
    expect(r.totalSold+r.totalShortage).toBe(r.totalDemand);
  });
  it('compares policies using identical demand samples', () => {
    const a=simulateDealership({...DEFAULT_OPTIONS,reviewPeriod:1});
    const b=simulateDealership({...DEFAULT_OPTIONS,reviewPeriod:10});
    expect(a.days.map(d=>d.demand)).toEqual(b.days.map(d=>d.demand));
  });
  it('ranks all ten policies by simulated profit without mutating the selected run', () => {
    const opt={...DEFAULT_OPTIONS}; const r=compareReviewPeriods(opt);
    expect(r).toHaveLength(10); expect(new Set(r.map(x=>x.period)).size).toBe(10);
    expect(r.map(x=>x.totalProfit)).toEqual(r.map(x=>x.totalProfit).sort((a,b)=>b-a));
    expect(opt).toEqual(DEFAULT_OPTIONS);
  });
});
