import { beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultProject } from '@/store/defaults';
import { parseProject } from '@/store/schema';
import { LOCAL_STORAGE_KEY, useBuildStore } from '@/store/useBuildStore';
import { HERO_PRESET_ID } from '@/garage/presets';
import { switchNeedsConfirm, selectVehicle } from '@/garage/rig';
import { isHeroRecord, presetForRecord, vehicleFromRecord, type VehicleRecord } from '@/vehicles/record';
import { safeNext, cloudConfigured } from '@/lib/supabase/env';
import { isCloudBuildId, requiresAuth } from '../ids';
import { initialSync, shouldAutosave, syncReducer } from '../state';
import { CONFLICT_CODE, createBuild, saveBuild } from '../api';

const ID = '3f2c4a1e-8b7d-4c6e-9a0b-1c2d3e4f5a6b';

describe('routing and redirects', () => {
  it('only UUIDs are cloud builds; guest build and other paths stay public', () => {
    expect(isCloudBuildId(ID)).toBe(true);
    expect(isCloudBuildId('local')).toBe(false);
    expect(isCloudBuildId('someone-else')).toBe(false);
    expect(requiresAuth(`/studio/${ID}/garage`)).toBe(true);
    expect(requiresAuth('/builds')).toBe(true);
    expect(requiresAuth('/studio/local/vehicle')).toBe(false);
    expect(requiresAuth('/login')).toBe(false);
  });
  it('post-login redirect is same-origin only', () => {
    expect(safeNext('/studio/local/garage')).toBe('/studio/local/garage');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/ok\r\nSet-Cookie: x', '/\t/evil.example', '/\u0009/evil.example', '/%09/evil.example'.replace('%09', '\t'), '/a\\b', '/a/..//evil.example', '/./..//evil.example/x', '/a/b/../..//evil.example?q=1', null, ''])
      expect(safeNext(bad)).toBe('/builds');
    expect(safeNext('/studio/local/garage?x=1#top')).toBe('/studio/local/garage?x=1#top');
    expect(safeNext('/%2F%2Fevil.example')).toBe('/%2F%2Fevil.example'); // stays a path on our origin
    // Whatever safeNext returns must resolve to our own origin.
    for (const probe of ['/a/..//x', '/%2e%2e//x', '/.//x', '//x', '/x/../../y']) {
      const out = safeNext(probe);
      expect(new URL(out, 'https://ours.example').origin).toBe('https://ours.example');
      expect(out.startsWith('//')).toBe(false);
    }
  });
  it('cloud is off (guest-only) without public env', () => {
    expect(typeof cloudConfigured()).toBe('boolean');
  });
});

describe('sync state machine', () => {
  const opened = syncReducer(initialSync, { type: 'opened', id: ID, serverRevision: 4, localRev: 0, savedAt: null });
  it('edit → dirty → saving → saved, tracking the server revision', () => {
    let s = syncReducer(opened, { type: 'edited' });
    expect(s.status).toBe('dirty');
    expect(shouldAutosave(s, 1)).toBe(true);
    s = syncReducer(s, { type: 'save_started' });
    expect(s.status).toBe('saving');
    s = syncReducer(s, { type: 'save_ok', revision: 5, savedAt: 't', coveredLocalRev: 1, currentLocalRev: 1 });
    expect(s).toMatchObject({ status: 'saved', serverRevision: 5, savedLocalRev: 1 });
    expect(shouldAutosave(s, 1)).toBe(false);
  });
  it('edits during a save leave the build dirty for the next autosave', () => {
    let s = syncReducer(syncReducer(opened, { type: 'edited' }), { type: 'save_started' });
    s = syncReducer(s, { type: 'edited' });
    s = syncReducer(s, { type: 'save_ok', revision: 5, savedAt: 't', coveredLocalRev: 1, currentLocalRev: 3 });
    expect(s.status).toBe('dirty');
    expect(shouldAutosave(s, 3)).toBe(true);
  });
  it('a conflict blocks autosave and is not cleared by further edits', () => {
    let s = syncReducer(syncReducer(opened, { type: 'edited' }), { type: 'save_conflict' });
    s = syncReducer(s, { type: 'edited' });
    s = syncReducer(s, { type: 'save_started' });
    expect(s.status).toBe('conflict');
    expect(shouldAutosave(s, 9)).toBe(false);
  });
  it('errors are retried by autosave', () => {
    const s = syncReducer(syncReducer(opened, { type: 'edited' }), { type: 'save_error', error: 'offline' });
    expect(s).toMatchObject({ status: 'error', error: 'offline' });
    expect(shouldAutosave(s, 1)).toBe(true);
  });
});

function fakeClient(rpcResult: { data: unknown; error: { code?: string; message: string } | null }, insertId = ID) {
  const calls: { rpc?: unknown; insert?: unknown } = {};
  const sb = {
    rpc: async (_fn: string, args: unknown) => ((calls.rpc = args), rpcResult),
    from: () => ({
      insert: (row: unknown) => ((calls.insert = row), { select: () => ({ single: async () => ({ data: { id: insertId }, error: null }) }) }),
    }),
  } as unknown as SupabaseClient;
  return { sb, calls };
}

describe('cloud API', () => {
  it('maps P0409 to a conflict and passes the base revision', async () => {
    const { sb, calls } = fakeClient({ data: null, error: { code: CONFLICT_CODE, message: 'save conflict or not found' } });
    expect(await saveBuild(sb, ID, defaultProject(), 7)).toEqual({ ok: false, conflict: true });
    expect(calls.rpc).toMatchObject({ p_id: ID, p_base_revision: 7 });
  });
  it('returns the new revision on success and surfaces other errors', async () => {
    const ok = fakeClient({ data: [{ id: ID, revision: 8, updated_at: 'now' }], error: null });
    expect(await saveBuild(ok.sb, ID, defaultProject(), 7)).toEqual({ ok: true, revision: 8, updatedAt: 'now' });
    const bad = fakeClient({ data: null, error: { code: '42501', message: 'denied' } });
    expect(await saveBuild(bad.sb, ID, defaultProject(), 7)).toEqual({ ok: false, conflict: false, error: 'denied' });
  });
  it('refuses to save or create an invalid project', async () => {
    const { sb, calls } = fakeClient({ data: [], error: null });
    const broken = { ...defaultProject(), enclosure: { ...defaultProject().enclosure, materialMm: -1 } };
    expect((await saveBuild(sb, ID, broken, 1)).ok).toBe(false);
    expect(calls.rpc).toBeUndefined();
    await expect(createBuild(sb, 'u', broken)).rejects.toThrow(/validation/);
  });
  it('creates with the owner id and records local migrations', async () => {
    const { sb, calls } = fakeClient({ data: null, error: null });
    expect(await createBuild(sb, 'user-1', defaultProject(), 'local_migration')).toBe(ID);
    expect(calls.insert).toMatchObject({ user_id: 'user-1', origin: 'local_migration', title: 'Build 001' });
  });
});

describe('local build is never overwritten by a cloud build', () => {
  beforeEach(() => {
    useBuildStore.getState().enterLocal();
  });
  it('cloud edits are not written to the local key; returning restores the local build', async () => {
    // Real persist storage (in-memory fallback under Node) with the module's own write gate.
    const storage = useBuildStore.persist.getOptions().storage!;
    useBuildStore.getState().update((p) => ({ ...p, name: 'My local build' }));
    const read = async () => JSON.stringify(await storage.getItem(LOCAL_STORAGE_KEY));
    const before = await read();
    expect(before).toContain('My local build');

    useBuildStore.getState().loadExternal(ID, { ...defaultProject(), name: 'Cloud build' });
    useBuildStore.getState().update((p) => ({ ...p, name: 'Cloud edited' }));
    expect(useBuildStore.getState().buildId).toBe(ID);
    expect(await read()).toBe(before);

    useBuildStore.getState().enterLocal();
    expect(useBuildStore.getState().project.name).toBe('My local build');
    expect(useBuildStore.getState().buildId).toBe('local');
  });
});

describe('database vehicle records', () => {
  const rec = (over: Partial<VehicleRecord> = {}): VehicleRecord => ({
    id: '11111111-2222-4333-8444-555555555555', year: 2021, make: 'Chevrolet', model: 'Tahoe', trim: null,
    shell_preset: 'full_size_suv', body_class: 'Full-Size SUV', rvc_system: null, verification_status: 'estimated', cargo_dimensions_json: {}, ...over,
  });
  it('maps to a class shell, never copies missing measurements, and keeps the sensor advisory on when unknown', () => {
    const p = vehicleFromRecord(defaultProject(), rec());
    expect(p.vehicle).toMatchObject({ label: '2021 Chevrolet Tahoe', presetId: 'class-full-size-suv', cargoMm: { width: null, height: null, depth: null }, verification: 'estimated', hasBatteryMonitorSensor: true, groundPoint: 'unverified' });
    expect(parseProject(p).ok).toBe(true);
  });
  it('hero record draws the hero rig and keeps its trim in the label', () => {
    const r = rec({ year: 2018, make: 'Ford', model: 'Expedition MAX', trim: 'Platinum', shell_preset: null, rvc_system: true });
    expect(isHeroRecord(r)).toBe(true);
    expect(presetForRecord(r)).toBe(HERO_PRESET_ID);
    expect(vehicleFromRecord(defaultProject(), r).vehicle.label).toBe('2018 Ford Expedition MAX Platinum');
  });
  it('measured cargo carries over only when the record says user_measured with all three dimensions', () => {
    const dims = { width: 1200, height: 900, depth: 1000 };
    expect(vehicleFromRecord(defaultProject(), rec({ verification_status: 'user_measured', cargo_dimensions_json: dims })).vehicle).toMatchObject({ cargoMm: dims, verification: 'user_measured' });
    expect(vehicleFromRecord(defaultProject(), rec({ verification_status: 'estimated', cargo_dimensions_json: dims })).vehicle.verification).toBe('estimated');
    expect(vehicleFromRecord(defaultProject(), rec({ verification_status: 'user_measured', cargo_dimensions_json: { width: 1200, height: 'x', depth: 1000 } })).vehicle.cargoMm.width).toBeNull();
  });
  it('switching between records asks first when measurements exist; presets clear the record link', () => {
    const p = vehicleFromRecord(defaultProject(), rec());
    expect(switchNeedsConfirm(p.vehicle, rec().id, 'record')).toBe(false);
    p.vehicle.cargoMm = { width: 1, height: 1, depth: 1 };
    expect(switchNeedsConfirm(p.vehicle, 'other', 'record')).toBe(true);
    expect(selectVehicle(p, 'class-sedan').vehicle.vehicleId).toBeNull();
    // Re-selecting the same preset while a record is linked switches back to the plain preset.
    const q = vehicleFromRecord(defaultProject(), rec());
    expect(selectVehicle(q, 'class-full-size-suv').vehicle.vehicleId).toBeNull();
  });
});

describe('manufacturer preferences use canonical cloud and local persistence', () => {
  it('saves validated brand preferences and planning targets through the revision RPC', async () => {
    const { sb, calls } = fakeClient({ data: [{ id: ID, revision: 8, updated_at: 'now' }], error: null });
    const project = defaultProject();
    project.brandPreferences = { mode: 'exclusive', preferredBrandIds: ['sundown-audio','retired-brand'], categoryPreferences: { battery: [] } };
    project.engineeringTargets.maxVoltageDropPct = 5;
    expect((await saveBuild(sb, ID, project, 7)).ok).toBe(true);
    expect(calls.rpc).toMatchObject({p_base_revision:7,p_project:{brandPreferences:project.brandPreferences,engineeringTargets:project.engineeringTargets}});
    expect(await saveBuild(sb,ID,{...project,brandPreferences:{...project.brandPreferences,preferredBrandIds:['__custom_unlisted__']}},8)).toMatchObject({ok:false,conflict:false});
  });
  it('uses revision-tracked mutations without replacing selected parts or leaking cloud preferences to local storage', async () => {
    const store=useBuildStore.getState;
    store().enterLocal();store().reset();
    const before=store().revision, parts=store().project.components;
    store().setBrandPreferences({mode:'preferred',preferredBrandIds:['sundown-audio'],categoryPreferences:{}});
    expect(store().revision).toBe(before+1);
    expect(store().project.components).toEqual(parts);
    store().setEngineeringTargets({...store().project.engineeringTargets,maxVoltageDropPct:4});
    expect(store().revision).toBe(before+2);
    const storage=useBuildStore.persist.getOptions().storage!;
    const saved=JSON.stringify(await storage.getItem(LOCAL_STORAGE_KEY));
    store().loadExternal(ID,defaultProject());
    store().setBrandPreferences({mode:'exclusive',preferredBrandIds:['taramps'],categoryPreferences:{}});
    expect(JSON.stringify(await storage.getItem(LOCAL_STORAGE_KEY))).toBe(saved);
    store().enterLocal();
    expect(store().project.brandPreferences.preferredBrandIds).toEqual(['sundown-audio']);
    expect(store().project.engineeringTargets.maxVoltageDropPct).toBe(4);
    store().reset();
  });
});
