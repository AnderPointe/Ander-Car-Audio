'use client';
/**
 * Database-driven Year → Make → Model → Trim selector. Reads the public
 * vehicles table through RLS with the publishable key; choosing a record
 * writes the vehicle through useBuildStore, so the HUD, fit check, Big 3
 * sensor logic and 3D Garage all update together.
 */
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useBuildStore } from '@/store/useBuildStore';
import { useGarageStore } from '@/store/useGarageStore';
import { switchNeedsConfirm } from '@/garage/rig';
import { VEHICLE_RECORD_COLUMNS, recordLabel, vehicleFromRecord, type VehicleRecord } from '@/vehicles/record';

const SEL = {
  dark: 'w-full rounded border border-line bg-ink px-2 py-1.5 text-sm disabled:opacity-50',
  light: 'w-full rounded-full border-0 bg-[var(--dash-inner)] px-3 py-1.5 text-[0.8125em] text-[var(--dash-ink)] disabled:opacity-50',
};

export function VehicleLookup({ compact = false, tone = 'dark' }: { compact?: boolean; tone?: 'dark' | 'light' }) {
  const sel = SEL[tone];
  const sb = supabaseBrowser();
  const vehicle = useBuildStore((s) => s.project.vehicle);
  const update = useBuildStore((s) => s.update);
  const [years, setYears] = useState<number[]>([]);
  const [makes, setMakes] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [trims, setTrims] = useState<VehicleRecord[]>([]);
  const [year, setYear] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [recId, setRecId] = useState('');
  const [pending, setPending] = useState<VehicleRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sb) return;
    void sb.rpc('vehicle_years').then(({ data, error: e }) => (e ? setError('Vehicle list unavailable.') : setYears((data as number[]) ?? [])));
  }, [sb]);
  useEffect(() => {
    setMakes([]); setMake(''); setModels([]); setModel(''); setTrims([]); setRecId('');
    if (!sb || !year) return;
    void sb.rpc('vehicle_makes', { p_year: Number(year) }).then(({ data }) => setMakes((data as string[]) ?? []));
  }, [sb, year]);
  useEffect(() => {
    setModels([]); setModel(''); setTrims([]); setRecId('');
    if (!sb || !year || !make) return;
    void sb.rpc('vehicle_models', { p_year: Number(year), p_make: make }).then(({ data }) => setModels((data as string[]) ?? []));
  }, [sb, year, make]);
  useEffect(() => {
    setTrims([]); setRecId('');
    if (!sb || !year || !make || !model) return;
    void sb
      .from('vehicles')
      .select(VEHICLE_RECORD_COLUMNS)
      .eq('year', Number(year))
      .eq('make', make)
      .eq('model', model)
      .order('trim', { ascending: true, nullsFirst: true })
      .limit(50)
      .then(({ data }) => {
        const rows = (data as VehicleRecord[]) ?? [];
        setTrims(rows);
        if (rows.length === 1) setRecId(rows[0]!.id);
      });
  }, [sb, year, make, model]);

  if (!sb) return null;

  const chosen = trims.find((t) => t.id === recId) ?? null;
  const apply = (r: VehicleRecord) => {
    update((p) => vehicleFromRecord(p, r));
    useGarageStore.getState().resetCamera();
    setPending(null);
  };
  const choose = () => chosen && (switchNeedsConfirm(vehicle, chosen.id, 'record') ? setPending(chosen) : apply(chosen));

  return (
    <section aria-label="Find your vehicle" className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className={`grid gap-2 ${compact ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 lg:grid-cols-5'}`}>
        <select id="ctl-vehicle-year" aria-label="Year" className={sel} value={year} onChange={(e) => setYear(e.target.value)} disabled={!years.length}>
          <option value="">Year</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select id="ctl-vehicle-make" aria-label="Make" className={sel} value={make} onChange={(e) => setMake(e.target.value)} disabled={!makes.length}>
          <option value="">Make</option>
          {makes.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select id="ctl-vehicle-model" aria-label="Model" className={sel} value={model} onChange={(e) => setModel(e.target.value)} disabled={!models.length}>
          <option value="">Model</option>
          {models.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select id="ctl-vehicle-trim" aria-label="Trim" className={sel} value={recId} onChange={(e) => setRecId(e.target.value)} disabled={!trims.length}>
          <option value="">Trim</option>
          {trims.map((t) => <option key={t.id} value={t.id}>{t.trim ?? 'All trims / not specified'}</option>)}
        </select>
        <button type="button" className={tone === 'light' ? 'rounded-full bg-[var(--dash-orange)] px-3 py-1.5 text-[0.8125em] text-white disabled:opacity-40' : 'btn-primary'} disabled={!chosen || chosen.id === vehicle.vehicleId} onClick={choose}>
          {chosen && chosen.id === vehicle.vehicleId ? 'Selected' : 'Use vehicle'}
        </button>
      </div>
      {chosen && (
        <p className="text-[11px] text-neutral-500">
          {recordLabel(chosen)} · {chosen.body_class ?? 'body class not recorded'} · drawn as a Class Shell (Estimated) ·{' '}
          {chosen.verification_status === 'user_measured' ? 'cargo measured' : 'cargo not measured — enter your measurements below'}
        </p>
      )}
      {pending && (
        <div role="alertdialog" aria-label="Confirm vehicle switch" className="flex flex-wrap items-center gap-2 rounded border border-orange/50 bg-orange/10 px-3 py-2 text-xs">
          <span>Switching to <strong>{recordLabel(pending)}</strong> clears the cargo measurements and ground inspection recorded for the current vehicle.</span>
          <button type="button" className="rounded bg-orange px-2 py-0.5 font-semibold text-black" onClick={() => apply(pending)}>Switch vehicle</button>
          <button type="button" className="rounded border border-line px-2 py-0.5" onClick={() => setPending(null)}>Cancel</button>
        </div>
      )}
      {error && <p className="text-xs text-orange">{error}</p>}
    </section>
  );
}
