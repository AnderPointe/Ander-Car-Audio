"""Sprint 3B browser checks — amplifier rack designer. Run against `next start -p 3123` (guest build)."""
import json
from playwright.sync_api import sync_playwright

U = 'http://localhost:3123'
issues = []; results = []

def ok(name, cond, extra=''):
    results.append(('PASS' if cond else 'FAIL') + f'  {name} {extra}')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 950}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: issues.append(f'{m.type}: {m.text[:200]}') if m.type == 'error' or (m.type == 'warning' and 'GL Driver' not in m.text and 'THREE.Clock' not in m.text and 'GPU stall' not in m.text) else None)
    pg.on('pageerror', lambda e: issues.append('pageerror: ' + str(e)[:200]))
    canvas = lambda: pg.locator('#ctl-rack-canvas')
    part = lambda i: pg.locator('#ctl-rack-canvas [data-part]').nth(i)
    hud = lambda: pg.locator('header[aria-label="System summary"]')

    pg.goto(U + '/studio/local/garage', wait_until='networkidle')
    before_hud = hud().inner_text()
    pg.get_by_role('tab', name='Amp Rack +').click()
    pg.get_by_role('button', name='Add a rack to this build').click()
    ok('rack designer opens with an empty panel', canvas().is_visible() and canvas().get_attribute('data-parts') == '0')

    pg.get_by_role('button', name='+ Amplifier').click()
    pg.get_by_role('button', name='+ DSP').click()
    ok('generic parts added (2)', canvas().get_attribute('data-parts') == '2')
    ok('generic parts are flagged estimated', '(est.)' in (canvas().text_content() or ''))
    ok('unverified geometry warning shown', pg.get_by_text('estimated or retailer-listed dimensions').first.is_visible())

    # Drag part 0 with the mouse; positions snap to the 10 mm grid.
    x0 = float(part(0).get_attribute('data-x')); y0 = float(part(0).get_attribute('data-y'))
    box = part(0).locator('rect').last.bounding_box()
    cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 60, cy + 40, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    x1 = float(part(0).get_attribute('data-x')); y1 = float(part(0).get_attribute('data-y'))
    ok('drag moves the part (right and down)', x1 > x0 and y1 < y0, f'({x0},{y0})→({x1},{y1})')
    ok('drag snaps to the grid', x1 % 10 == 0 and y1 % 10 == 0)

    # Keyboard: arrows move one grid step, R rotates.
    canvas().focus(); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(150)
    ok('arrow key moves one grid step', float(part(0).get_attribute('data-x')) == x1 + 10)
    pg.keyboard.press('r'); pg.wait_for_timeout(150)
    ok('R rotates 90°', part(0).get_attribute('data-rotation') == '90')

    # Force a collision through the inspector (X/Y of part 0 onto part 1).
    tx, ty = part(1).get_attribute('data-x'), part(1).get_attribute('data-y')
    pg.fill('#ctl-rack-part-x', tx); pg.fill('#ctl-rack-part-y', ty); pg.wait_for_timeout(400)
    ok('collision is critical and blocks rack drawings', pg.get_by_text('overlap').first.is_visible() and pg.locator('#rack-gate').get_attribute('data-state') == 'blocked')
    ok('rack issues reach the HUD', hud().inner_text() != before_hud)
    pg.get_by_role('link', name='Enclosure & CAD').click(); pg.wait_for_url('**/enclosure')
    ok('rack collision does not block the enclosure cut sheet', not pg.get_by_role('button', name='SVG').is_disabled())
    pg.locator('header[aria-label="System summary"] button[aria-haspopup]').filter(has_text='warning').click()
    pg.get_by_role('menuitem').filter(has_text='overlap').first.click(); pg.wait_for_url('**/garage'); pg.wait_for_timeout(1200)
    ok('rack warning navigates to the rack canvas', pg.evaluate('document.activeElement && document.activeElement.id') == 'ctl-rack-canvas')

    # Resolve, then export a planning-only template with acknowledgment.
    part(1).locator('rect').last.click()  # the DSP is drawn on top of the amplifier
    pg.fill('#ctl-rack-part-x', '-300'); pg.fill('#ctl-rack-part-y', '100'); pg.wait_for_timeout(400)
    ok('a rotated part hanging off the panel is still critical', pg.get_by_text('extends past the rack panel edge').first.is_visible() and pg.locator('#rack-gate').get_attribute('data-state') == 'blocked')
    part(0).locator('rect').last.click()
    pg.fill('#ctl-rack-part-x', '200'); pg.fill('#ctl-rack-part-y', '0'); pg.wait_for_timeout(400)
    ok('gate reopens after the fix (planning-only)', pg.locator('#rack-gate').get_attribute('data-state') == 'planning_only')
    pg.get_by_role('button', name='Template SVG').click()
    dlg = pg.get_by_role('dialog'); ok('acknowledgment required', dlg.is_visible())
    dlg.get_by_role('checkbox').check()
    with pg.expect_download() as d: pg.get_by_role('button', name='Export planning copy').click()
    svg = open(d.value.path()).read()
    ok('template is 1:1 mm and stamped PLANNING ONLY', 'mm"' in svg and 'PLANNING ONLY' in svg and '(EST.)' in svg, d.value.suggested_filename)
    ok('rack BOM lists sheet and fasteners, unpriced', pg.get_by_text('sheet (1220 × 2440 mm)').is_visible() and pg.get_by_text('Unpriced: no verified prices').is_visible())
    ok('not eligible for fabrication while sizes are estimated', pg.locator('#rack-eligibility').get_attribute('data-eligible') == 'false')

    # Persistence + 3D.
    pg.reload(wait_until='networkidle'); pg.wait_for_timeout(600)
    pg.get_by_role('tab', name='Amp Rack').click()
    ok('rack persists across reload', canvas().get_attribute('data-parts') == '2' and part(1).get_attribute('data-x') == '-300')
    pg.get_by_role('tab', name='Showroom').click()
    pg.wait_for_selector('[data-garage-viewport] canvas', timeout=20000); pg.wait_for_timeout(1500)
    ok('3D garage renders the rack', pg.locator('[data-garage-viewport]').get_attribute('data-rack') == '2')
    pg.get_by_role('button', name='Cargo / Trunk', exact=True).click(); pg.wait_for_timeout(2500)
    pg.screenshot(path='/tmp/shots/3b-rack-3d.png')
    pg.get_by_role('tab', name='Amp Rack').click(); pg.wait_for_timeout(400)
    pg.screenshot(path='/tmp/shots/3b-rack-designer.png')
    ok('no console or page errors', len(issues) == 0, str(issues[:3]))
    b.close()

print('\n'.join(results)); print('CONSOLE ISSUES:', len(issues)); [print('  ', i) for i in issues[:10]]
