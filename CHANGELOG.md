# Changelog

## Unreleased — Sprint 3A: 3D Garage
- `/studio/[buildId]/garage` is live (was a scheduled placeholder); 3D Garage unlocked in navigation.
- Vehicle selector with body-class filters: 2018 Expedition MAX hero plus Full-Size SUV, Crew Cab Truck, Mid-Size Crossover, Sedan and Coupe class shells. Every card shows its geometry badge; no preset claims a verified scan.
- Showroom: reflective floor, Custom Audio Shop / Midnight Street / Clean Studio lighting, selective bloom, automatic quality step-down, WebGL context-loss and no-WebGL fallbacks. Three.js stays code-split to this route.
- Zone cameras (Exterior turntable, Cargo, Cabin, Under-Hood) with damped transitions and animated hood, rear panel and doors; Reset Camera.
- Standard ANCHOR_* / COLLIDER_* nodes on every rig (mm in data, metres in scene, Y-up, forward −Z).
- Live enclosure from the geometry worker, PROXY parts, clearance colouring, finishes and LED accents, Demo Mode with engine voltage/current readout.
- Project schema: `vehicle.presetId` (defaults to the hero; older saves load unchanged; persist key unchanged).
- Tests: 132 unit (114 + 18), browser 26 + 16 + 32.

## v0.2.2 — Sprint 2B-R2 baseline (2026-11-27)
- Imported canonical Sprint 2B-R2 workspace as the repository baseline.
- 20-SKU catalog with separate identity / specs / price / CAD readiness axes; 3 SKUs recommendable.
- Wire profiles (Car Audio Standard, Advanced Engineering), ABYC ampacity with engine-bay derate.
- Ford BMS sensor routing matrix, grounding validation, BOM/cost, catalog proxies.
- Migration 0005: cloud build storage, `save_build` optimistic-revision RPC, per-operation RLS.
- CI: typecheck, unit tests, production build on `main` / `staging`.
