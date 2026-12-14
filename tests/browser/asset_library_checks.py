"""Asset library browser checks + thumbnail capture. Run against `next start -p 3123`.

  python tests/browser/asset_library_checks.py            checks only
  python tests/browser/asset_library_checks.py --thumbs   also writes public/assets/library/thumbs/*.png
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright
from browser_support import launch_chromium, OUT

U = 'http://localhost:3123'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GEN = json.load(open(os.path.join(ROOT, 'data/asset-library/generated.json')))
IDS = sorted({g['asset_id'] for g in GEN})
THUMBS = '--thumbs' in sys.argv
SHOTS = OUT
results, issues = [], []

def ok(name, cond, extra=''):
    results.append(('PASS' if cond else 'FAIL') + f'  {name} {extra}')

def watch(pg):
    pg.on('console', lambda m: issues.append(f'{m.type}: {m.text[:200]}') if m.type == 'error' and not (THUMBS and '404' in m.text) else None)
    pg.on('pageerror', lambda e: issues.append('pageerror: ' + str(e)[:200]))

def wait_ready(pg):
    pg.wait_for_selector('[data-asset-canvas][data-ready="1"]', timeout=30000)
    pg.wait_for_timeout(700)  # let Bounds settle

with sync_playwright() as p:
    b = launch_chromium(p)
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); watch(pg)
    pg.goto(U + '/assets', wait_until='networkidle')
    ok('preview-only banner visible', pg.locator('[data-preview-banner]').is_visible())
    ok('50 preview rows listed by default', pg.locator('[data-asset-row]').count() == 50, str(pg.locator('[data-asset-row]').count()))
    wait_ready(pg)
    ok('default asset renders a canvas', pg.locator('[data-asset-canvas] canvas').count() == 1)
    ok('anchor list shown', pg.locator('[data-anchor-list] li').count() > 5)
    ok('dimensions shown as unknown', 'unknown (not sourced)' in pg.locator('[data-asset-detail]').inner_text())
    pg.screenshot(path=f'{SHOTS}/assets-page.png')

    pg.select_option('select[aria-label="Production"]', 'all')
    ok('all 661 rows reachable', pg.locator('[data-asset-row]').count() == 661)
    pg.select_option('select[aria-label="Kind"]', 'sku_candidate')
    ok('82 SKU candidates', pg.locator('[data-asset-row]').count() == 82)
    pg.locator('[data-asset-row]').first.click()
    ok('SKU without mesh explains the Q01/Q02 block', 'Q01/Q02' in pg.locator('[data-viewer]').inner_text())
    pg.select_option('select[aria-label="Kind"]', 'all'); pg.select_option('select[aria-label="Production"]', 'preview')

    if THUMBS:
        out = os.path.join(ROOT, 'public/assets/library/thumbs'); os.makedirs(out, exist_ok=True)
        tp = b.new_context(viewport={'width': 900, 'height': 640}).new_page()
        tp.goto(U + '/assets', wait_until='networkidle')
        tp.locator('[data-toggle-anchors]').uncheck()
        for i in IDS:
            tp.locator(f'[data-asset-row="{i}"]').click()
            wait_ready(tp)
            tp.locator('[data-asset-canvas] canvas').screenshot(path=f'/tmp/thumb_{i}.png')
        tp.close()

    # mobile: LOD1 is chosen
    m = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True).new_page(); watch(m)
    t0 = time.time(); m.goto(U + '/assets', wait_until='networkidle'); wait_ready(m)
    ok('mobile loads LOD1', m.locator('[data-asset-canvas]').get_attribute('data-lod') == '1', f'{time.time() - t0:.1f}s to first render')
    m.screenshot(path=f'{SHOTS}/assets-mobile.png')
    b.close()

if THUMBS:
    from PIL import Image
    for i in IDS:
        im = Image.open(f'/tmp/thumb_{i}.png').convert('RGB')
        w, h = im.size; side = min(w, int(h * 1.6))
        im = im.crop(((w - side) // 2, 0, (w + side) // 2, h)).resize((320, 200), Image.LANCZOS)
        im.save(os.path.join(ROOT, f'public/assets/library/thumbs/{i}.png'), optimize=False)

print('\n'.join(results)); print('CONSOLE ISSUES:', len(issues)); [print('  ', i) for i in issues[:10]]
sys.exit(1 if issues or any(r.startswith('FAIL') for r in results) else 0)
