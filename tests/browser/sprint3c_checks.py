"""Sprint 3C browser checks — Parts & Export Center. Run against `next start -p 3123` (guest build)."""
import csv, io
from playwright.sync_api import sync_playwright
from browser_support import launch_chromium, OUT

U = 'http://localhost:3123'
issues = []; results = []

def ok(name, cond, extra=''):
    results.append(('PASS' if cond else 'FAIL') + f'  {name} {extra}')

with sync_playwright() as p:
    b = launch_chromium(p, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 950}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: issues.append(f'{m.type}: {m.text[:200]}') if m.type == 'error' or (m.type == 'warning' and 'GL Driver' not in m.text and 'THREE.Clock' not in m.text) else None)
    pg.on('pageerror', lambda e: issues.append('pageerror: ' + str(e)[:200]))

    pg.goto(U + '/studio/local/vehicle', wait_until='networkidle')
    pg.get_by_role('link', name='Parts & Exports').click(); pg.wait_for_url('**/exports')
    ok('export center opens from the nav', pg.get_by_role('heading', name='Parts & Export Center').is_visible())
    for sec in ['Components', 'Wiring & Electrical', 'Fabrication Materials', 'Hardware & Accessories']:
        ok(f'section {sec}', pg.get_by_text(sec, exact=False).first.is_visible())
    ok('engine-derived consumables (ring terminals, main fuse)', pg.locator('[data-line^="cons:elec:ring:"]').count() > 0 and pg.locator('[data-line="cons:elec:main-fuse"]').count() == 1)
    sheet = pg.locator('[data-line="mdf"]')
    ok('enclosure sheets computed from the cut list (planning estimate)', sheet.count() == 1 and 'planning estimate' in sheet.inner_text() and 'TBD' not in sheet.inner_text())
    missing = pg.locator('[data-price-status="missing"]').count()
    ok('missing prices are shown as missing, never $0', missing > 0 and pg.get_by_text('price missing').count() == missing and pg.locator('#budget-summary').get_attribute('data-unpriced') == str(missing))
    ok('partial-total warning shown', pg.get_by_text('not counted as $0').is_visible())

    pg.fill('#ctl-budget', '100'); pg.wait_for_timeout(300)
    ok('budget remaining shown as an upper bound', pg.get_by_text('at most').is_visible())

    row = pg.locator('[data-line="cons:elec:grommet"]')
    row.locator('select').select_option('have'); pg.wait_for_timeout(200)
    pg.get_by_role('button', name='Have', exact=True).click()
    ok('status filter shows owned items', pg.locator('[data-line="cons:elec:grommet"]').count() == 1 and pg.locator('tbody tr').count() == 1)
    pg.get_by_role('button', name='All', exact=True).click()

    with pg.expect_download() as d: pg.get_by_role('button', name='Purchasing list (CSV)').click()
    rows = list(csv.DictReader(io.StringIO(open(d.value.path(), encoding='utf-8').read())))
    ok('purchasing CSV has sourcing columns', rows and {'sku', 'unit_price_usd', 'price_status', 'retailer', 'url', 'status'} <= set(rows[0].keys()))
    miss = [r for r in rows if r['price_status'] == 'missing']
    ok('CSV leaves unknown prices blank, not 0', miss and all(r['unit_price_usd'] == '' and r['line_total_usd'] == '' for r in miss))
    ok('CSV excludes items already owned', not any('grommet' in r['item'].lower() for r in rows))
    with pg.expect_download() as d2: pg.get_by_role('button', name='Materials & consumables (CSV)').click()
    ok('materials CSV lists sheet goods', 'Enclosure sheet' in open(d2.value.path(), encoding='utf-8').read())

    av = lambda f: pg.locator(f'[data-format="{f}"]').get_attribute('data-state')
    ok('STEP/STL refused without validated geometry', av('step') == 'unsupported' and av('stl') == 'unsupported')
    ok('CAD formats follow the enclosure gate', av('dxf') in ('available', 'acknowledge', 'blocked'), av('dxf'))

    pg.reload(wait_until='networkidle'); pg.wait_for_timeout(500)
    ok('budget and status persist', pg.input_value('#ctl-budget') == '100' and pg.locator('[data-line="cons:elec:grommet"] select').input_value() == 'have')

    # Rack lines flow into the master BOM.
    pg.goto(U + '/studio/local/garage', wait_until='networkidle')
    pg.get_by_role('tab', name='Amp Rack +').click(); pg.get_by_role('button', name='Add a rack to this build').click()
    pg.get_by_role('button', name='+ Amplifier').click(); pg.wait_for_timeout(300)
    pg.get_by_role('link', name='Parts & Exports').click(); pg.wait_for_url('**/exports')
    ok('rack sheet and hardware appear in the master BOM', pg.locator('[data-line="rack:panel"]').count() == 1 and pg.locator('[data-line="rack:standoffs"]').count() == 1)
    ok('rack drawings listed under DXF', ',' in (av('dxf') or ''), av('dxf'))
    pg.screenshot(path=f'{OUT}/3c-exports.png', full_page=True)

    m = b.new_page(viewport={'width': 390, 'height': 844})
    m.goto(U + '/studio/local/exports', wait_until='networkidle'); m.wait_for_timeout(500)
    ok('mobile export center no horizontal overflow', m.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 0)
    ok('no console or page errors', len(issues) == 0, str(issues[:3]))
    b.close()

print('\n'.join(results)); print('CONSOLE ISSUES:', len(issues)); [print('  ', i) for i in issues[:10]]
