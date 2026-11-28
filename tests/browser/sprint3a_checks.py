"""Sprint 3A browser checks — 3D Garage. Run against `next start -p 3123`."""
import json
from playwright.sync_api import sync_playwright

U = 'http://localhost:3123'
issues = []; results = []

def ok(name, cond, extra=''):
    results.append(('PASS' if cond else 'FAIL') + f'  {name} {extra}')

def watch(pg):
    pg.on('console', lambda m: issues.append(f'{m.type}: {m.text[:200]}') if m.type == 'error' or (m.type == 'warning' and 'GL Driver' not in m.text and 'THREE.Clock' not in m.text and 'GPU stall' not in m.text) else None)
    pg.on('pageerror', lambda e: issues.append('pageerror: ' + str(e)[:200]))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 950})
    pg = ctx.new_page(); watch(pg)
    vp = lambda: pg.locator('[data-garage-viewport]')
    hud = lambda: pg.locator('header[aria-label="System summary"]')
    zone_state = lambda: pg.locator('#garage-zone-state')
    cam = lambda: json.loads(vp().get_attribute('data-camera') or '{}')

    # --- Mount via nav ---
    pg.goto(U + '/studio/local/vehicle', wait_until='networkidle')
    pg.get_by_role('link', name='3D Garage').click(); pg.wait_for_url('**/garage')
    pg.wait_for_selector('[data-garage-viewport] canvas', timeout=20000)
    pg.wait_for_function("() => !!document.querySelector('[data-garage-viewport]')?.getAttribute('data-camera')", timeout=20000)
    ok('garage canvas mounts from nav', vp().locator('canvas').count() == 1)
    ok('camera pose published', bool(cam().get('p')), str(cam()))
    ok('hero vehicle selected by default', vp().get_attribute('data-preset') == 'ford-expedition-max-2018')
    ok('hero card badged Class Shell (Estimated)', pg.locator('[data-preset-card="ford-expedition-max-2018"]').inner_text().lower().find('class shell (estimated)') >= 0)
    ok('unmeasured cargo → amber/estimated clearance', vp().get_attribute('data-clearance') == 'estimated')
    ok('estimated-geometry disclaimer visible', pg.get_by_text('nothing here is verified fitment or CNC-ready', exact=False).is_visible())
    pg.screenshot(path='/tmp/shots/3a-exterior.png')

    # --- Camera zones ---
    expected = {
        'Cargo / Trunk': ('cargo', {'hood': False, 'liftgate': True, 'doors': False}),
        'Cabin / Doors': ('cabin', {'hood': False, 'liftgate': False, 'doors': True}),
        'Under-Hood': ('under_hood', {'hood': True, 'liftgate': False, 'doors': False}),
        'Exterior': ('exterior', {'hood': False, 'liftgate': False, 'doors': False}),
    }
    prev = cam().get('p')
    for label, (zid, panels) in expected.items():
        pg.get_by_role('button', name=label, exact=True).click()
        # The pose is published every 20 frames; software GL can be slow, so wait for it rather than sleeping.
        pg.wait_for_function("z => { const a = document.querySelector('[data-garage-viewport]').getAttribute('data-camera'); return a && JSON.parse(a).zone === z }", arg=zid, timeout=15000)
        pg.wait_for_timeout(1500)
        ok(f'zone {zid}: state + panels', zone_state().get_attribute('data-zone') == zid and json.loads(zone_state().get_attribute('data-panels')) == panels, zone_state().get_attribute('data-panels'))
        c = cam(); ok(f'zone {zid}: camera moved', c.get('zone') == zid and c.get('p') != prev, str(c))
        prev = c.get('p')
        if zid != 'exterior': pg.screenshot(path=f'/tmp/shots/3a-{zid}.png')
    pg.get_by_role('button', name='Cabin / Doors', exact=True).click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Hood closed').click()
    ok('manual panel toggle keeps zone', zone_state().get_attribute('data-zone') == 'cabin' and json.loads(zone_state().get_attribute('data-panels'))['hood'] is True)
    pg.get_by_role('button', name='Reset Camera').click(); pg.wait_for_timeout(1500)
    ok('reset camera → exterior, all closed', zone_state().get_attribute('data-zone') == 'exterior' and json.loads(zone_state().get_attribute('data-panels')) == expected['Exterior'][1])

    # --- Vehicle switching updates HUD + rig ---
    pg.get_by_role('button', name='Sedan', exact=True).click()
    ok('class filter narrows cards', pg.locator('#vehicle-selector-cards [data-preset-card]').count() == 1)
    pg.locator('[data-preset-card="class-sedan"]').click(); pg.wait_for_timeout(1200)
    ok('switch → rig preset updated', vp().get_attribute('data-preset') == 'class-sedan')
    ok('switch → HUD vehicle updated', 'Sedan (class shell)' in hud().inner_text(), hud().inner_text()[:80])
    pg.get_by_role('button', name='All', exact=True).click()
    pg.locator('[data-preset-card="ford-expedition-max-2018"]').click(); pg.wait_for_timeout(800)
    ok('switch back to hero', 'Expedition MAX' in hud().inner_text())

    # --- Measured cargo → clearance colours; switching asks before clearing ---
    pg.get_by_role('link', name='Vehicle & Fitment').click(); pg.wait_for_url('**/vehicle')
    pg.get_by_label('Width (narrowest)').fill('50'); pg.get_by_label('Height (lowest)').fill('36'); pg.get_by_label('Depth').fill('42')
    pg.get_by_role('radio', name='I measured my vehicle').click(); pg.wait_for_timeout(300)
    pg.get_by_role('link', name='3D Garage').click(); pg.wait_for_url('**/garage'); pg.wait_for_selector('[data-garage-viewport] canvas'); pg.wait_for_timeout(1500)
    ok('measured + fits → green/clear', vp().get_attribute('data-clearance') == 'clear', vp().get_attribute('data-clearance'))
    ok('hero card badged User-Measured', 'user-measured' in pg.locator('[data-preset-card="ford-expedition-max-2018"]').inner_text().lower())
    pg.locator('[data-preset-card="class-coupe"]').click()
    ok('switch with measurements asks first', pg.get_by_role('alertdialog', name='Confirm vehicle switch').is_visible())
    pg.get_by_role('button', name='Cancel').click()
    ok('cancel keeps vehicle', vp().get_attribute('data-preset') == 'ford-expedition-max-2018')

    # --- Enclosure edit reflects in the garage ---
    before = vp().get_attribute('data-enclosure')
    pg.get_by_role('link', name='Enclosure & CAD').click(); pg.wait_for_url('**/enclosure')
    pg.fill('#ctl-box-width', '60'); pg.wait_for_timeout(800)
    pg.get_by_role('link', name='3D Garage').click(); pg.wait_for_url('**/garage'); pg.wait_for_selector('[data-garage-viewport] canvas'); pg.wait_for_timeout(1500)
    after = vp().get_attribute('data-enclosure')
    ok('enclosure edit reflected in garage', before != after and after.startswith('1524x'), f'{before} → {after}')
    ok('oversized box → red/clip', vp().get_attribute('data-clearance') == 'clip', vp().get_attribute('data-clearance'))
    pg.screenshot(path='/tmp/shots/3a-clip.png')
    pg.get_by_role('link', name='Enclosure & CAD').click(); pg.wait_for_url('**/enclosure'); pg.fill('#ctl-box-width', '36'); pg.wait_for_timeout(500)
    pg.get_by_role('link', name='3D Garage').click(); pg.wait_for_url('**/garage'); pg.wait_for_selector('[data-garage-viewport] canvas'); pg.wait_for_timeout(1200)

    # --- Showroom controls + demo mode ---
    pg.get_by_role('button', name='Showroom').click()
    for preset in ['midnight_street', 'clean_studio', 'audio_shop']:
        pg.select_option('#ctl-garage-lighting', preset); pg.wait_for_timeout(700)
        pg.screenshot(path=f'/tmp/shots/3a-light-{preset}.png')
    pg.select_option('#ctl-garage-finish', 'acrylic_window'); pg.wait_for_timeout(300)
    rev_before = pg.evaluate("JSON.parse(localStorage.getItem('anderaudio:project:v1')).state.revision")
    pg.check('#ctl-garage-demo'); pg.wait_for_timeout(800)
    readout = pg.get_by_role('status', name='Demo readout')
    ok('demo readout shows engine volts/amps', readout.is_visible() and ' V' in readout.inner_text() and ' A' in readout.inner_text(), readout.inner_text()[:90] if readout.count() else '')
    rev_after = pg.evaluate("JSON.parse(localStorage.getItem('anderaudio:project:v1')).state.revision")
    ok('visual toggles do not bump build revision', rev_before == rev_after, f'{rev_before}→{rev_after}')
    pg.uncheck('#ctl-garage-demo')
    pg.check('#ctl-garage-perf'); pg.wait_for_timeout(2500)
    perf = json.loads(vp().get_attribute('data-perf') or '{}')
    ok('performance readout publishes FPS / p95 / quality', perf.get('fps', 0) > 0 and 'p95ms' in perf and pg.locator('#garage-perf').is_visible() and 'FPS' in pg.locator('#garage-perf').inner_text(), str(perf))
    pg.uncheck('#ctl-garage-perf')

    # --- Confirmed switch clears measurements ---
    pg.locator('[data-preset-card="class-crew-cab-truck"]').click()
    pg.get_by_role('button', name='Switch vehicle').click(); pg.wait_for_timeout(1200)
    ok('confirmed switch → truck, cargo reset to estimated', vp().get_attribute('data-preset') == 'class-crew-cab-truck' and vp().get_attribute('data-clearance') == 'estimated')
    pg.get_by_role('button', name='Cargo / Trunk', exact=True).click(); pg.wait_for_timeout(1600)
    pg.screenshot(path='/tmp/shots/3a-truck-cargo.png')
    pg.locator('[data-preset-card="ford-expedition-max-2018"]').click(); pg.wait_for_timeout(600)

    # --- Other routes don't load three.js; nothing broke ---
    ok('no console / WebGL errors on garage', len(issues) == 0, str(issues[:3]))

    # --- Tablet layout ---
    t = b.new_page(viewport={'width': 820, 'height': 1180}); watch(t)
    t.goto(U + '/studio/local/garage', wait_until='networkidle'); t.wait_for_selector('[data-garage-viewport] canvas'); t.wait_for_timeout(1500)
    ok('tablet garage no horizontal overflow', t.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 0)
    t.screenshot(path='/tmp/shots/3a-tablet.png')
    t.close()

    # --- WebGL unavailable → fallback card, no crash ---
    b2 = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'])
    f = b2.new_page(); errs = []
    f.on('pageerror', lambda e: errs.append(str(e)[:200]))
    f.goto(U + '/studio/local/garage', wait_until='networkidle'); f.wait_for_timeout(1200)
    ok('no-WebGL fallback card', f.get_by_text('3D view unavailable').is_visible() and len(errs) == 0, str(errs[:2]))
    b2.close(); b.close()

print('\n'.join(results)); print('CONSOLE ISSUES:', len(issues)); [print('  ', i) for i in issues[:10]]
