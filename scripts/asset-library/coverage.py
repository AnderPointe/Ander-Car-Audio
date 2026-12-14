#!/usr/bin/env python3
"""Write docs/asset-library-coverage.md from data/asset-library (QA Q15).

Every manifest row is accounted for: preview generated, blocked (SKU
waiting on Q01/Q02), style option (modifier), or not started.
"""
import collections, json, sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
d = lambda f: json.loads((root / 'data/asset-library' / f).read_text())
manifest, gen, brands, series = d('manifest.json'), d('generated.json'), d('brands.json'), d('series.json')
report = d('import_report.json')
built = {g['asset_id'] for g in gen}

def state(m):
    if m['asset_id'] in built: return 'preview_generated'
    if m['asset_kind'] == 'sku_candidate': return 'blocked_q01_q02'
    if m['asset_kind'] == 'style_option': return 'style_option'
    return 'not_started'

rows = collections.defaultdict(collections.Counter)
for m in manifest:
    rows[m['category']][state(m)] += 1
    rows[m['category']]['total'] += 1

out = ['# Asset library coverage (generated)', '',
       f"Source workbooks: `{report['sources']['production']['file']}` (sha256 `{report['sources']['production']['sha256'][:12]}…`), "
       f"`{report['sources']['catalog']['file']}` (sha256 `{report['sources']['catalog']['sha256'][:12]}…`).", '',
       '## Manifest rows by category (QA Q15)', '',
       '| Category | Total | Preview generated | SKU blocked (Q01/Q02) | Style option | Not started | Verified |',
       '|---|---:|---:|---:|---:|---:|---:|']
tot = collections.Counter()
for c in sorted(rows):
    r = rows[c]; tot.update(r)
    out.append(f"| {c} | {r['total']} | {r['preview_generated']} | {r['blocked_q01_q02']} | {r['style_option']} | {r['not_started']} | 0 |")
out.append(f"| **All** | **{tot['total']}** | **{tot['preview_generated']}** | **{tot['blocked_q01_q02']}** | **{tot['style_option']}** | **{tot['not_started']}** | **0** |")
assert tot['total'] == len(manifest) == sum(tot[k] for k in ('preview_generated', 'blocked_q01_q02', 'style_option', 'not_started'))

eras = ['1990s', '2000s', '2010s', '2020s']
CANON = {
    'amps': 'Amplifiers', 'amplifiers': 'Amplifiers', 'high-end amplifiers': 'Amplifiers', 'dsp amplifiers': 'DSP',
    'subs': 'Subwoofers', 'subwoofers': 'Subwoofers', 'powered bass': 'Subwoofers', 'powered bass tubes': 'Subwoofers',
    'speakers': 'Speakers', 'midrange': 'Speakers', 'tweeters': 'Speakers', 'pro audio': 'Speakers', 'marine': 'Speakers',
    'agm batteries': 'Batteries', 'batteries': 'Batteries', 'lithium': 'Batteries', 'lithium batteries': 'Batteries', 'chargers': 'Batteries',
    'head units': 'Head units', 'source units': 'Head units', 'android head units': 'Head units', 'retro head units': 'Head units', 'multimedia': 'Head units',
    'dsp': 'DSP', 'processors': 'DSP', 'eq': 'DSP', 'loc': 'Signal & integration', 'line drivers': 'Signal & integration',
    'adapters': 'Signal & integration', 'harnesses': 'Signal & integration', 'vehicle interfaces': 'Signal & integration',
    'radio integration modules': 'Signal & integration', 'camera integrations': 'Signal & integration', 'dash kits': 'Signal & integration',
    'antennas': 'Signal & integration', 'bluetooth': 'Signal & integration', 'rca': 'Wiring',
    'wiring': 'Wiring', 'install kits': 'Wiring', 'install accessories': 'Install & accessories', 'accessories': 'Install & accessories',
    'tools': 'Install & accessories', 'meters': 'Install & accessories', 'dash cameras': 'Install & accessories',
    'enclosures': 'Enclosures & racks', 'amplifier racks': 'Enclosures & racks', 'lighting': 'Lighting', 'high output alternators': 'Power support',
}
BRAND_AS_CATEGORY = {'axxess', 'pac', 'echomaster', 'stinger'}
def canon(c):
    k = c.strip().lower()
    return 'Unclassified (brand name in category column)' if k in BRAND_AS_CATEGORY else CANON.get(k, 'Unclassified: ' + c)
for b in brands:
    b['categories'] = sorted({canon(c) for c in b['categories']})
cats = sorted({c for b in brands for c in b['categories']})
out += ['', '## Brand coverage by category and era', '',
        f"{len(brands)} brands after alias resolution ({len(d('brand_aliases.json'))} aliases folded in). "
        'Research status for every brand: **not started** — the counts below are the workbook\'s era hints, not verified product availability.', '',
        '| Category | Brands | ' + ' | '.join(eras) + ' | Era hint missing | Researched |', '|---|---:|' + '---:|' * (len(eras) + 2)]
for c in cats:
    bs = [b for b in brands if c in b['categories']]
    counts = [sum(1 for b in bs if b['eras'] and e in b['eras']) for e in eras]
    out.append(f"| {c} | {len(bs)} | " + ' | '.join(map(str, counts)) + f" | {sum(1 for b in bs if not b['eras'])} | 0 |")
out += ['', f"Series references: {len(series)} (none promoted to SKUs).", '',
        '## Data-quality findings', '']
for c in report['source_id_collisions']:
    out.append(f"- Source ID `{c['source_id']}` ({c['source_sheet']}) is used by {', '.join(c['asset_ids'])}; {c['resolution']}.")
out.append("- Brand_Research `categories` mixes case and synonyms (e.g. 'amps'/'Amplifiers') and in some rows holds a brand name (Axxess, PAC, EchoMaster, Stinger); the table above normalises them, the seed data keeps the original text.")
out.append(f"- Manifest rows with any dimension: {report['manifest_rows_with_any_dimension']} of {len(manifest)}.")
out.append('- Wire profiles: jacket OD and minimum bend radius are blank for all 17 gauges.')
(root / 'docs/asset-library-coverage.md').write_text('\n'.join(out) + '\n')
print('\n'.join(out[:30]))
