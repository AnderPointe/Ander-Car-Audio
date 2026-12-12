from playwright.sync_api import sync_playwright
from browser_support import launch_chromium, OUT, ExpectedErrors
U='http://localhost:3123'
issues=[]; results=[]
def ok(name, cond, extra=''):
    results.append(('PASS' if cond else 'FAIL')+f'  {name} {extra}')
with sync_playwright() as p:
    b=launch_chromium(p, args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':950}, accept_downloads=True)
    pg=ctx.new_page()
    # The unknown-build check below requests one exact URL on purpose and asserts its 404. Only that
    # URL's "Failed to load resource" is allowed, once, after its 404 response is observed.
    expected = ExpectedErrors(); UNKNOWN = U + '/studio/someone-else/vehicle'
    expected.attach(pg, issues.append)
    pg.on('console', lambda m: issues.append(f'{m.type}: {m.text[:160]}') if m.type=='warning' and 'GL Driver' not in m.text and 'THREE.Clock' not in m.text else None)
    pg.on('pageerror', lambda e: issues.append('pageerror: '+str(e)[:200]))
    pg.goto(U+'/', wait_until='networkidle')
    ok('root redirects to vehicle', pg.url.endswith('/studio/local/vehicle'), pg.url)
    ok('seven nav items', pg.locator('aside nav > *').count()==7)
    ok('5 enabled links (3A garage + 3C exports released)', pg.locator('aside nav a').count()==5)
    hud=lambda: pg.locator('header[aria-label="System summary"]')
    ok('HUD height 64px', round(hud().bounding_box()['height'])==64, str(hud().bounding_box()['height']))
    font=pg.evaluate("getComputedStyle(document.body).fontFamily"); ok('Inter loaded', 'Inter' in font, font)
    ok('bg #080B0F', pg.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(8, 11, 15)')
    pg.screenshot(path=f'{OUT}/2a-vehicle.png')

    # Cross-tab: edit enclosure width → HUD changes, persists across sections
    pg.get_by_role('link', name='Enclosure & CAD').click(); pg.wait_for_url('**/enclosure'); pg.wait_for_selector('canvas')
    before=hud().inner_text()
    pg.fill('#ctl-box-width','40'); pg.wait_for_timeout(700)
    after=hud().inner_text()
    ok('HUD enclosure volume updates live', before!=after)
    pg.get_by_role('link', name='Electrical & Big 3').click(); pg.wait_for_url('**/electrical')
    ok('HUD identical after section change', hud().inner_text()==after)
    pg.fill('#ctl-alt-rated','400'); pg.wait_for_timeout(300)
    ok('HUD electrical updates from electrical tab', hud().inner_text()!=after)
    e_hud=hud().inner_text()
    pg.get_by_role('link', name='Enclosure & CAD').click(); pg.wait_for_url('**/enclosure')
    ok('enclosure input kept (40 in)', pg.input_value('#ctl-box-width')=='40')
    ok('HUD still matches', hud().inner_text()==e_hud)

    # Planning-only export with acknowledgment
    pg.get_by_role('button', name='SVG').click()
    dlg=pg.get_by_role('dialog'); ok('ack dialog opens', dlg.is_visible())
    ok('confirm disabled until acknowledged', pg.get_by_role('button', name='Export planning copy').is_disabled())
    pg.keyboard.press('Escape'); ok('Esc closes dialog', pg.get_by_role('dialog').count()==0)
    pg.get_by_role('button', name='DXF').click(); pg.get_by_role('dialog').get_by_role('checkbox').check()
    with pg.expect_download() as d: pg.get_by_role('button', name='Export planning copy').click()
    path=d.value.path(); txt=open(path).read()
    ok('planning export stamped', 'PLANNING ONLY' in txt and 'planning' in d.value.suggested_filename, d.value.suggested_filename)

    # Critical warning → export blocked, warning navigation to control
    pg.select_option('#ctl-sub-wiring', 'parallel|parallel'); pg.wait_for_timeout(300)
    ok('critical blocks export', pg.get_by_role('button', name='SVG').is_disabled())
    pg.get_by_role('link', name='Vehicle & Fitment').click(); pg.wait_for_url('**/vehicle')
    pg.locator('header[aria-label="System summary"] button[aria-haspopup]').filter(has_text='warning').click()
    item=pg.get_by_role('menuitem').filter(has_text='minimum').first
    item.click(); pg.wait_for_url('**/enclosure'); pg.wait_for_timeout(1200)
    ok('warning navigates and focuses control', pg.evaluate('document.activeElement && document.activeElement.id')=='ctl-sub-wiring', str(pg.evaluate('document.activeElement && document.activeElement.id')))
    pg.screenshot(path=f'{OUT}/2a-enclosure.png')
    pg.select_option('#ctl-sub-wiring', 'series|parallel')

    # Scheduled module + 404 + collapse + reload persistence
    pg.goto(U+'/studio/local/pairer', wait_until='networkidle')
    ok('scheduled module page', pg.get_by_text('Scheduled · Sprint 4').is_visible())
    expected.expect(UNKNOWN, 404)
    r=pg.goto(UNKNOWN); ok('unknown build id → 404', r.status==404, str(r.status))
    # Negative control: the allowance must not cover anything else. A missing static resource and an
    # unrelated 404 page on a separate page must both still be reported as console errors.
    probe_issues=[]; probe=ctx.new_page()
    probe_expected=ExpectedErrors(); probe_expected.expect(UNKNOWN, 404); probe_expected.attach(probe, probe_issues.append)
    probe.goto(U+'/studio/local/vehicle', wait_until='networkidle')
    probe.evaluate("() => new Promise(r => { const s = document.createElement('script'); s.src = '/_next/static/ci-missing-resource.js'; s.onerror = r; document.head.appendChild(s); })")
    probe.goto(U+'/studio/another-unknown/vehicle'); probe.wait_for_timeout(300)
    ok('unrelated missing resources still fail (404 allowance is exact-URL only)',
       sum('Failed to load resource' in i for i in probe_issues) >= 2, str(len(probe_issues)))
    probe.close()
    pg.goto(U+'/studio/local/vehicle', wait_until='networkidle')
    pg.get_by_role('button', name='Collapse navigation').click(); pg.wait_for_timeout(200)
    w=pg.locator('aside').bounding_box()['width']; ok('collapsed nav 64px', round(w)==64, str(w))
    pg.reload(wait_until='networkidle'); pg.wait_for_timeout(400)
    ok('collapse persists', round(pg.locator('aside').bounding_box()['width'])==64)
    pg.get_by_role('button', name='Expand navigation').click(); pg.wait_for_timeout(200)
    ok('expanded nav 248px', round(pg.locator('aside').bounding_box()['width'])==248)
    pg.goto(U+'/studio/local/enclosure', wait_until='networkidle'); pg.wait_for_selector('#ctl-box-width')
    ok('build persists across reload', pg.input_value('#ctl-box-width')=='40')
    pg.goto(U+'/studio/local/electrical', wait_until='networkidle'); pg.wait_for_selector('.react-flow__node'); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{OUT}/2a-electrical.png')

    m=b.new_page(viewport={'width':390,'height':844})
    for sec in ['vehicle','enclosure','electrical']:
        m.goto(U+'/studio/local/'+sec, wait_until='networkidle'); m.wait_for_timeout(700)
        ok(f'mobile {sec} no overflow', m.evaluate('document.documentElement.scrollWidth - window.innerWidth')<=0)
    m.screenshot(path=f'{OUT}/2a-mobile.png')
    b.close()
print('\n'.join(results)); print('CONSOLE ISSUES:', len(issues)); [print('  ',i) for i in issues[:10]]
