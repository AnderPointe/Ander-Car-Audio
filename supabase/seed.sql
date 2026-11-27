-- Seed: hero vehicle (2018 Ford Expedition MAX Platinum).
--
-- IMPORTANT: every number below is a PLACEHOLDER marked 'estimated'.
-- Replace with tape-measured or manufacturer values and bump
-- verification_status before any fabrication output is trusted.
-- compatibility.checkFit() warns on anything not verified.

insert into vehicles (year, make, model, trim, frame_type, stock_alt_amps, rvc_system, cargo_dimensions_json, verification_status)
values (
  2018, 'Ford', 'Expedition MAX', 'Platinum', 'body_on_frame',
  null,   -- TODO: confirm alternator rating for this build (check the alternator label)
  true,   -- Ford battery-monitoring sensor on the negative terminal
  jsonb_build_object(
    'behind_3rd_row', jsonb_build_object('width', null, 'height', null, 'depth', null),
    'behind_2nd_row_3rd_folded', jsonb_build_object('width', null, 'height', null, 'depth', null),
    'notes', 'Measure at the narrowest point (wheel wells) and the lowest point of the liftgate opening.'
  ),
  'estimated'
);

insert into vehicle_ground_points (vehicle_id, zone, location_name, rvc_sensor_loop_required, anchor_node_name, prep_notes)
select v.id, gp.zone::ground_zone, gp.location_name, gp.rvc, gp.anchor, gp.notes
from vehicles v,
(values
  ('engine_bay', 'Battery negative → body ground (factory strap)', true,  'ANCHOR_GROUND_BOLT_1',
     'Upgrade on the chassis side of the battery-monitoring sensor. Do not bypass the sensor.'),
  ('engine_bay', 'Engine block ground',                            false, 'ANCHOR_GROUND_BOLT_2',
     'Locate factory engine-to-body strap; add parallel 1/0 run.'),
  ('cargo',      'Rear cargo-area body ground (amp rack)',         false, 'ANCHOR_GROUND_BOLT_3',
     'Bare metal, star washer, seal with paint after torque. Confirm location and thread on the vehicle.')
) as gp(zone, location_name, rvc, anchor, notes)
where v.year = 2018 and v.make = 'Ford' and v.model = 'Expedition MAX' and v.trim = 'Platinum';

-- Components: load from a verified CSV rather than hand-typed specs, e.g.
--   \copy components (category, brand, model, tier, street_price, rms_watts, impedance_ohms,
--                     coil_count, amp_ratings_json, efficiency_pct, dimensions_json,
--                     chemistry, amp_hours, alt_idle_amps, affiliate_url, spec_source_url)
--   from 'supabase/components.csv' with (format csv, header true);
