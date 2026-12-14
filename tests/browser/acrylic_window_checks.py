"""Acrylic top window: form, engine result, 3D pane, cut-sheet export behind the existing gate (guest build)."""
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
    pg.on('console', lambda m: issues.append(f'{m.type}: {m.text[:160]}') if m.type == 'error' or (m.type == 'warning' and 'GL Driver' not in m.text and 'THREE.Clock' not in m.text) else None)
    pg.on('pageerror', lambda e: issues.append('pageerror: ' + str(e)[:200]))
    pg.goto(U + '/studio/local/enclosure', wait_until='networkidle'); pg.wait_for_selector('#ctl-box-width'); pg.wait_for_selector('canvas')

    ok('window off by default', not pg.is_checked('#ctl-window-enabled'))
    ok('no window note in cut list when off', pg.locator('#fab-window-note').count() == 0)
    pg.check('#ctl-window-enabled'); pg.wait_for_selector('#window-result', timeout=15000)
    res = pg.inner_text('#window-result')
    ok('pocket, opening and holes reported', 'Pocket' in res and 'Viewing opening' in res and 'Screw holes' in res, res.replace('\n', ' | '))
    ok('default sheet sits flush', 'flush' in res)
    ok('planning defaults labelled', pg.get_by_text('Planning defaults, not material data').is_visible())
    ok('cut list splits top from bottom', pg.get_by_role('cell', name='Top (acrylic window)').count() == 1 and pg.get_by_role('cell', name='Bottom', exact=True).count() == 1)
    ok('cut list window note shown', pg.locator('#fab-window-note').is_visible())

    # Too-thick sheet → proud warning, still buildable
    pg.fill('#ctl-window-thickness', '0.75'); pg.keyboard.press('Tab'); pg.wait_for_timeout(800)
    ok('thick sheet reported proud', 'proud' in pg.inner_text('#window-result'))
    ok('proud warning in enclosure notes', pg.get_by_text('stands', exact=False).first.is_visible())
    pg.fill('#ctl-window-thickness', '0.25'); pg.keyboard.press('Tab'); pg.wait_for_timeout(800)

    # Planning export carries the pocket layer and drill holes, still stamped PLANNING ONLY
    pg.get_by_role('button', name='DXF').click(); pg.get_by_role('dialog').get_by_role('checkbox').check()
    with pg.expect_download() as d: pg.get_by_role('button', name='Export planning copy').click()
    txt = open(d.value.path()).read()
    ok('DXF has pocket layer', 'POCKET_6_35MM' in txt)
    ok('DXF has drill circles', txt.count('\nCIRCLE\n') >= 8, str(txt.count('\nCIRCLE\n')))
    ok('DXF still stamped planning only, never CNC-ready', 'PLANNING ONLY' in txt and 'CNC-READY' not in txt.upper().replace(' ', '-'))
    pg.get_by_role('button', name='SVG').click(); pg.get_by_role('dialog').get_by_role('checkbox').check()
    with pg.expect_download() as d: pg.get_by_role('button', name='Export planning copy').click()
    svg = open(d.value.path()).read()
    ok('SVG draws dashed pocket and holes', 'stroke-dasharray' in svg and svg.count('<circle ') >= 8)

    # Oversized sheet → critical, export blocked, plain top restored
    pg.fill('#ctl-window-length', '40'); pg.keyboard.press('Tab'); pg.wait_for_timeout(900)
    ok('oversized sheet explained', pg.get_by_text('No window fits with these sizes').is_visible())
    ok('critical window blocks export', pg.get_by_role('button', name='DXF').is_disabled())
    pg.fill('#ctl-window-length', '24'); pg.keyboard.press('Tab'); pg.wait_for_timeout(900)
    ok('export re-enabled after fix', not pg.get_by_role('button', name='DXF').is_disabled())

    pg.screenshot(path=f'{OUT}/acrylic-window.png')
    pg.goto(U + '/studio/local/enclosure', wait_until='networkidle'); pg.wait_for_selector('#ctl-box-width')
    ok('window setting persists across reload', pg.is_checked('#ctl-window-enabled'))
    b.close()
print('\n'.join(results)); print('CONSOLE ISSUES:', len(issues)); [print('  ', i) for i in issues[:10]]
