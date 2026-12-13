# Dealership simulation import (prototype)

Upstream: https://github.com/ZeyTrack/Car-Dealer-Simulation at f3a3578e8e03f2b0f3f0b42dc8fd833a167ad25a. Original MIT files preserved with matching blob SHAs under vendor/car-dealer-simulation/. The source PDF was copied, not analyzed. No Python dependencies installed or run.

## Browser adaptation
- Standalone /dealership route with scenario inputs, seeded demand/lead times, inventory/shortages, simulated net profit, 1–10-day reorder interval comparison and paginated ledger.
- Retains upstream 10 inventory / 5 showroom capacity, initial 3 inventory + 4 showroom, initial 5-car shipment, demand and lead-time probabilities, margin/holding/order cost parameters.
- Intentionally corrects source issues: sales use actual units sold; holding fees apply to ending stock; orders account for outstanding orders; shipments cannot be overwritten; initial arrival is explicit; shortages are lost sales rather than a persistent negative-stock backlog; comparisons use the same daily demand and lead-time random samples. Results are not expected to equal original Python output.
- No vehicle identities or 3D assets in upstream. No player ledger, employee workflow, actual career save, cloud storage, vehicle catalog or engineering engine mutations. Do not install a second gameplay store until the actual Garage Career source is located.
- The canonical connected repository does not yet contain the reported Garage Career implementation. This isolated prototype is intentionally not added to the existing dashboard navigation during PR #18 visual acceptance. Integrate only after locating the real career code and obtaining release approval.
- 12 Vitest tests added; inspect hosted results before claiming pass. Existing browser CI failure remains a separate release blocker. Keep branch unmerged until PR #18 acceptance, integration and browser verification.

Next: reconcile the actual AnderShowroom project, map per-vehicle inventory IDs to the 282-entry catalog without fabricated specs, integrate atomic game cash/stock transactions and persisted career state, then 3D showroom and employee work orders. Preserve game/engineering separation and owner-controlled production.
