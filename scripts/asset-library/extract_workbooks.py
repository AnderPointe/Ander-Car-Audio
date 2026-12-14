#!/usr/bin/env python3
"""Extract the two Ander asset workbooks into versioned JSON seed files.

Usage:
  python3 -I scripts/asset-library/extract_workbooks.py CATALOG.xlsx PRODUCTION.xlsx [OUT_DIR]

Rules (see docs/asset-library-pilot.md):
  * Every sheet is treated as data. Cell text is never executed or interpreted
    as an instruction (the workbooks contain prose "instructions" columns; they
    are copied as text only).
  * Every row keeps its source sheet and source ID; re-running produces
    byte-identical output for identical input (idempotent, sorted keys).
  * Blank cells stay null. Nominal class is never copied into an outer
    dimension. No dimension is inferred.
  * Series rows, size classes, placeholders and style options are never
    promoted to verified product SKUs: every SKU row is imported with
    identity_status = 'candidate' until Q01 evidence exists.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

import openpyxl

# Brand rows that are not separate brands. Each maps to its parent brand id
# plus the reason. Decided from the names in Brand_Research only; anything
# not listed here stays a distinct brand pending research.
BRAND_ALIASES = {
    'LC2i (AudioControl)': ('AudioControl', 'product name, not a brand'),
    'Hifonics Brutus': ('Hifonics', 'product series of Hifonics'),
    'Crunch Ground Pounder': ('Crunch', 'product series of Crunch'),
    'Boss Elite': ('Boss Audio', 'product line of Boss Audio'),
    'PPI': ('Precision Power', 'abbreviation of Precision Power'),
    'RF Punch': ('Rockford Fosgate', 'product series of Rockford Fosgate'),
    'RF Power': ('Rockford Fosgate', 'product series of Rockford Fosgate'),
    'SMD / Steve Meade Designs': ('SMD', 'long and short name in one row'),
}

ERA_ORDER = ['1990s', '2000s', '2010s', '2020s']


def norm_brand(name: str) -> str:
    return re.sub(r'[^a-z0-9]', '', name.lower())


def clean(v):
    if v is None:
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


def sheet_rows(wb, name):
    ws = wb[name]
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return []
    head = [str(h).strip() for h in rows[0] if h is not None]
    out = []
    for r in rows[1:]:
        if r is None or all(c is None for c in r):
            continue
        out.append({h: clean(r[i]) if i < len(r) else None for i, h in enumerate(head)})
    return out


def era_span(hint):
    """'1990s-Current' -> ['1990s','2000s','2010s','2020s']; None stays None."""
    if not hint:
        return None
    m = re.match(r'(\d{4}s)\s*-\s*(Current|\d{4}s)', str(hint))
    if not m:
        return [hint] if hint in ERA_ORDER else None
    a, b = m.group(1), m.group(2)
    if a not in ERA_ORDER:
        return None
    end = len(ERA_ORDER) - 1 if b == 'Current' else ERA_ORDER.index(b)
    return ERA_ORDER[ERA_ORDER.index(a): end + 1]


def main(cat_path: str, prod_path: str, out_dir: str) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    cat = openpyxl.load_workbook(cat_path, read_only=True, data_only=True)
    prod = openpyxl.load_workbook(prod_path, read_only=True, data_only=True)

    sources = {}
    for label, p in (('catalog', cat_path), ('production', prod_path)):
        sources[label] = {'file': Path(p).name.split('-', 1)[-1], 'sha256': hashlib.sha256(Path(p).read_bytes()).hexdigest()}

    # ---- brands: dedupe + aliases -------------------------------------------------
    research = sheet_rows(prod, 'Brand_Research')
    master = {r['brand_id']: r for r in sheet_rows(cat, 'Brand_Master')}
    by_norm = {}
    brands, aliases = [], []
    for r in research:
        name = r['brand_or_alias']
        if name in BRAND_ALIASES:
            continue
        key = norm_brand(name)
        if key in by_norm:
            aliases.append({'alias': name, 'brand_id': by_norm[key], 'reason': 'normalised-name duplicate', 'source_id': r['brand_id']})
            continue
        by_norm[key] = r['brand_id']
        m = master.get(r['brand_id'], {})
        brands.append({
            'brand_id': r['brand_id'],
            'name': name,
            'origin_country': m.get('origin_country'),
            'era_hint': r.get('era_hint'),
            'eras': era_span(r.get('era_hint')),
            'categories': [c.strip() for c in (r.get('categories') or '').split(';') if c.strip()],
            'priority': r.get('priority'),
            'research_status': 'not_started',
            'official_catalog_url': r.get('official_catalog_url'),
            'source_sheet': 'Brand_Research',
        })
    # SMD row is "SMD / Steve Meade Designs": keep one brand called SMD.
    for r in research:
        name = r['brand_or_alias']
        if name not in BRAND_ALIASES:
            continue
        parent, reason = BRAND_ALIASES[name]
        pid = by_norm.get(norm_brand(parent))
        if pid is None:  # parent not present as its own row: the row becomes the brand
            pid = r['brand_id']
            by_norm[norm_brand(parent)] = pid
            brands.append({'brand_id': pid, 'name': parent, 'origin_country': None, 'era_hint': r.get('era_hint'),
                           'eras': era_span(r.get('era_hint')),
                           'categories': [c.strip() for c in (r.get('categories') or '').split(';') if c.strip()],
                           'priority': r.get('priority'), 'research_status': 'not_started',
                           'official_catalog_url': r.get('official_catalog_url'), 'source_sheet': 'Brand_Research'})
        aliases.append({'alias': name, 'brand_id': pid, 'reason': reason, 'source_id': r['brand_id']})

    def brand_id_for(name):
        if not name:
            return None
        if name in BRAND_ALIASES:
            name = BRAND_ALIASES[name][0]
        return by_norm.get(norm_brand(name))

    # ---- series ------------------------------------------------------------------
    series = []
    for r in sheet_rows(prod, 'Series_Research'):
        series.append({'series_id': r['series_id'], 'brand_id': brand_id_for(r['brand']), 'brand_name': r['brand'],
                       'series': r['series'], 'category': r['category'], 'reference_url': r.get('reference_url'),
                       'research_status': 'not_started', 'is_sku': False})

    # ---- templates / ports / gates / wire profiles ---------------------------------
    templates = sheet_rows(prod, 'Templates')
    ports = sheet_rows(prod, 'Port_Schema')
    gates = sheet_rows(prod, 'QA_Gates')
    wires = []
    for r in sheet_rows(prod, 'Wire_Profiles'):
        jacket = r.get('jacket_od_mm')
        bend = r.get('min_bend_radius_mm')
        wires.append({
            'profile_id': r['profile_id'], 'display_gauge': r['display_gauge'], 'awg_number': r['awg_number'],
            'bare_equiv_diameter_mm': r['bare_equiv_diameter_mm'], 'bare_equiv_area_mm2': r['bare_equiv_area_mm2'],
            # Only numbers are measurements. Prose in these columns is a note, never an OD.
            'jacket_od_mm': jacket if isinstance(jacket, (int, float)) else None,
            'min_bend_radius_mm': bend if isinstance(bend, (int, float)) else None,
            'material_options': r.get('material_options'),
            'note': '; '.join(str(x) for x in (r.get('note'), None if isinstance(jacket, (int, float)) else jacket,
                                               None if isinstance(bend, (int, float)) else bend) if x),
        })

    # ---- manifest ----------------------------------------------------------------
    DIM_KEYS = ('width_mm', 'height_mm', 'depth_mm', 'mount_depth_mm', 'cutout_mm')
    manifest = []
    sku_brand_missing = []
    for r in sheet_rows(prod, 'Asset_Manifest'):
        kind = {'SKU research': 'sku_candidate', 'Generic template': 'generic_template', 'Style option': 'style_option'}[r['asset_kind']]
        dims = {k: r.get(k) if isinstance(r.get(k), (int, float)) else None for k in DIM_KEYS}
        b_id = brand_id_for(r.get('brand')) if kind == 'sku_candidate' else None
        if kind == 'sku_candidate' and b_id is None:
            sku_brand_missing.append(r['asset_id'])
        manifest.append({
            'asset_id': r['asset_id'], 'source_sheet': r['source_sheet'], 'source_id': r['source_id'],
            'category': r['category'], 'label': r['asset_label'], 'asset_kind': kind,
            'brand_id': b_id, 'brand_name': r.get('brand') if kind == 'sku_candidate' else None,
            'model': r.get('model') if kind == 'sku_candidate' else None,
            # Generic rows sometimes carry the nominal class in the model column; keep it out of identity.
            'nominal_class': r.get('nominal_class') if kind == 'sku_candidate' else (r.get('nominal_class') or r.get('model')),
            'era_hint': r.get('era_hint'), 'eras': era_span(r.get('era_hint')),
            'dimensions_mm': dims,
            'dimension_status': 'unknown' if all(v is None for v in dims.values()) else 'partial_unverified',
            'identity_status': 'candidate' if kind == 'sku_candidate' else 'not_applicable',
            'template_id': r['template_id'], 'mesh_parts': r.get('mesh_parts'), 'material_guidance': r.get('material_guidance'),
            'mounting_rule': r.get('mounting_rule'), 'anchor_candidates': r.get('anchor_candidates'),
            'reference_url': r.get('reference_url'), 'measurement_url': r.get('measurement_url'),
            'license_evidence': r.get('license_evidence'), 'priority': r.get('priority'),
            'production_status': 'not_started', 'glb_path': None,
        })

    def dump(name, data):
        (out / name).write_text(json.dumps(data, indent=1, sort_keys=True, ensure_ascii=False) + '\n')

    dump('brands.json', sorted(brands, key=lambda b: b['brand_id']))
    dump('brand_aliases.json', sorted(aliases, key=lambda a: a['alias']))
    dump('series.json', series)
    dump('templates.json', templates)
    dump('ports.json', ports)
    dump('qa_gates.json', gates)
    dump('wire_profiles.json', wires)
    dump('manifest.json', manifest)
    dump('import_report.json', {
        'sources': sources,
        'counts': {'manifest': len(manifest), 'brands': len(brands), 'brand_aliases': len(aliases),
                   'series': len(series), 'templates': len(templates), 'ports': len(ports),
                   'qa_gates': len(gates), 'wire_profiles': len(wires)},
        'manifest_rows_with_any_dimension': sum(1 for m in manifest if m['dimension_status'] != 'unknown'),
        'sku_candidates_without_brand_match': sku_brand_missing,
        'source_id_collisions': [
            {'source_sheet': k[0], 'source_id': k[1], 'asset_ids': [m['asset_id'] for m in manifest if (m['source_sheet'], m['source_id']) == k],
             'resolution': 'kept both rows; natural key is (source_sheet, source_id, category)'}
            for k in sorted({(m['source_sheet'], m['source_id']) for m in manifest
                             if sum(1 for x in manifest if (x['source_sheet'], x['source_id']) == (m['source_sheet'], m['source_id'])) > 1})
        ],
    })
    print(json.dumps({'manifest': len(manifest), 'brands': len(brands), 'aliases': len(aliases)}))


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'data/asset-library')
