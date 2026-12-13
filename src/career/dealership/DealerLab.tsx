'use client';
import Link from 'next/link';
import { useState } from 'react';
import { compareReviewPeriods, DEFAULT_OPTIONS, DEALER_RULES, EXPECTED_DEMAND, EXPECTED_LEAD_TIME, simulateDealership, type DealerOptions } from './simulation';

const dollars = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const field = 'w-full rounded border border-line bg-ink p-2 text-white focus:outline-2 focus:outline-aqua';
export function DealerLab() {
  const [days, setDays] = useState(String(DEFAULT_OPTIONS.days));
  const [seed, setSeed] = useState(String(DEFAULT_OPTIONS.seed));
  const [period, setPeriod] = useState(String(DEFAULT_OPTIONS.reviewPeriod));
  const [options, setOptions] = useState<DealerOptions>(DEFAULT_OPTIONS);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const result = simulateDealership(options);
  const ranked = compareReviewPeriods(options);
  const best = ranked[0];
  return <main className="min-h-screen bg-ink p-4 text-white md:p-8">
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-aqua">AnderShowroom / Garage Career · prototype</p><h1 className="text-3xl font-semibold">Dealership simulation lab</h1></div>
        <Link className="btn" href="/studio/local/dashboard">Back to Engineering Studio</Link>
      </header>
      <p className="text-sm text-neutral-300">Run repeatable stock and sales scenarios. All money, vehicles and results below are fictional gameplay values. No engineering records, cloud saves or real balances are changed.</p>
      <form className="grid gap-4 rounded-xl border border-line bg-panel p-4 sm:grid-cols-3" onSubmit={e=>{
        e.preventDefault();
        try {
          if(!days.trim() || !seed.trim() || !period.trim()) throw new Error('Enter all simulation inputs.');
          const next={days:Number(days),seed:Number(seed),reviewPeriod:Number(period)};
          simulateDealership(next); setOptions(next); setOffset(0); setError('');
        } catch(e) { setError(e instanceof Error ? e.message : 'Invalid simulation inputs.'); }
      }}>
        <label className="space-y-1 text-sm">Simulation days<input className={field} type="number" min="1" max="3650" step="1" required value={days} onChange={e=>setDays(e.target.value)}/></label>
        <label className="space-y-1 text-sm">Random seed<input className={field} type="number" min="0" max="4294967295" step="1" required value={seed} onChange={e=>setSeed(e.target.value)}/></label>
        <label className="space-y-1 text-sm">Review interval (days)<input className={field} type="number" min="1" max="10" step="1" required value={period} onChange={e=>setPeriod(e.target.value)}/></label>
        <div className="sm:col-span-3"><button className="btn-primary" type="submit">Run scenario</button>{error && <p className="mt-2 text-orange" role="alert">{error}</p>}</div>
      </form>
      <section aria-label="Scenario results" aria-live="polite" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[['Simulated net profit',dollars(result.totalProfit)],['Vehicles sold',String(result.totalSold)],['Unmet demand',String(result.totalShortage)],['Demand fulfilled',result.fillRate===null?'N/A':number(result.fillRate*100)+'%'],['Days with shortages',String(result.shortageDays)],['Average daily profit',dollars(result.averageProfit)],['Average stock',number(result.averageInventory+result.averageShowroom)],['Best interval this seed',best?best.period+' days':'N/A']].map(([label,value])=><div key={label} className="rounded-xl border border-line bg-panel p-4"><p className="text-xs text-neutral-400">{label}</p><p className="num mt-2 text-xl font-semibold">{value}</p></div>)}
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-panel p-4"><h2 className="text-lg font-semibold">Simulation assumptions</h2><dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <dt>Stock / showroom capacity</dt><dd>{DEALER_RULES.maxInventory} / {DEALER_RULES.maxShowroom}</dd>
          <dt>Margin per sale</dt><dd>{dollars(DEALER_RULES.marginPerSale)}</dd>
          <dt>Daily holding per car</dt><dd>{dollars(DEALER_RULES.holdingCostPerVehicleDay)}</dd>
          <dt>Fee per order</dt><dd>{dollars(DEALER_RULES.orderCost)}</dd>
          <dt>Mean demand (observed / expected)</dt><dd>{number(result.averageDemand)} / {EXPECTED_DEMAND}</dd>
          <dt>Mean lead time (observed / expected)</dt><dd>{result.averageLeadTime===null?'N/A':number(result.averageLeadTime)} / {EXPECTED_LEAD_TIME}</dd>
        </dl><p className="mt-3 text-xs text-neutral-400">Unfilled demand counts as lost sales. The initial order is already paid for in this scenario. Reorders include outstanding shipments and holding fees use ending stock.</p></div>
        <div className="rounded-xl border border-line bg-panel p-4"><h2 className="text-lg font-semibold">Reorder policy comparison</h2><p className="text-xs text-neutral-400">Same demand sequence across all intervals; not a universal optimum.</p>
          <div className="mt-3 space-y-2">{ranked.map(r=><div className="flex justify-between gap-2 border-b border-line pb-1 text-sm" key={r.period}><span>{r.period} day{r.period===1?'':'s'} · {r.shortageDays} shortage days</span><span className="num">{dollars(r.totalProfit)}</span></div>)}</div>
        </div>
      </section>
      <section className="rounded-xl border border-line bg-panel p-4"><h2 className="text-lg font-semibold">Daily ledger</h2><p className="text-xs text-neutral-400">Days {offset+1}–{Math.min(offset+30,result.days.length)} of {result.days.length}</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm"><thead><tr>{['Day','Demand','Sold','Short','Arrived','Inventory','Showroom','Ordered','In transit','Net profit'].map(x=><th key={x} scope="col" className="border-b border-line px-2 py-2">{x}</th>)}</tr></thead><tbody>{result.days.slice(offset,offset+30).map(d=><tr key={d.day}>{[d.day,d.demand,d.sold,d.shortage,d.arrivals,d.inventory,d.showroom,d.ordered,d.outstanding,dollars(d.netProfit)].map((x,i)=><td className="num border-b border-line px-2 py-2" key={i}>{x}</td>)}</tr>)}</tbody></table></div>
        <div className="mt-3 flex gap-2"><button className="btn" disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-30))}>Previous</button><button className="btn" disabled={offset+30>=result.days.length} onClick={()=>setOffset(offset+30)}>Next</button></div>
      </section>
      <footer className="text-xs text-neutral-400">Adapted from <a className="underline" href="https://github.com/ZeyTrack/Car-Dealer-Simulation">ZeyTrack / Car-Dealer-Simulation</a>, MIT © 2024 ZeyTrack. Original source and license retained in repository.</footer>
    </div>
  </main>;
}
