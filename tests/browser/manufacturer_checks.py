"""Manufacturer workspace smoke/regression checks. No hosted data writes."""
import os
from playwright.sync_api import sync_playwright

URL = 'http://localhost:3123/studio/local'
OUT = os.environ.get('SHOWROOM_DIR', '/tmp/shots')
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    ctx = browser.new_context(viewport={'width':1408,'height':1056})
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL+'/vehicle', wait_until='networkidle')
    pg.locator('[data-manufacturer-link]').click()
    pg.get_by_role('heading',name='Manufacturer Intelligence').wait_for()
    assert pg.get_by_role('article').count() == 61
    print('PASS  61 directory cards')
    pg.get_by_role('button',name='Subwoofers',exact=True).click()
    pg.get_by_label('Search manufacturers').fill('Sundown')
    assert pg.get_by_role('article').count() == 1
    print('PASS  category and search')
    pg.get_by_role('button',name='Exclusive',exact=True).click()
    pg.get_by_role('button',name='Prefer Sundown Audio').click()
    pg.reload(wait_until='networkidle')
    assert pg.get_by_role('button',name='Exclusive',exact=True).get_attribute('aria-pressed') == 'true'
    print('PASS  persisted preference mode')
    pg.get_by_role('button',name='Subwoofers',exact=True).click()
    assert pg.get_by_role('button',name='Remove preference for Sundown Audio').get_attribute('aria-pressed') == 'true'
    print('PASS  persisted category preference')
    pg.get_by_label('Search manufacturers').fill('Sundown')
    pg.get_by_role('button',name='View models').click()
    assert pg.get_by_text('Manufacturer spec',exact=False).count() > 0
    print('PASS  actual catalog model evidence')
    pg.screenshot(path=os.path.join(OUT,'manufacturers-light.png'))
    pg.get_by_role('button',name='Switch to dark theme').click()
    assert pg.locator('.brand-library').get_attribute('data-theme') == 'dark'
    pg.screenshot(path=os.path.join(OUT,'manufacturers-dark.png'))
    print('PASS  dark theme')
    pg.get_by_role('link',name='Enclosure',exact=True).click()
    pg.wait_for_url('**/enclosure')
    options=pg.locator('select').filter(has=pg.locator('option[value="sundown-sa12-v3-d2"]')).first
    assert options.count() == 1
    print('PASS  workspace retains selected brand catalog models')
    pg.goto(URL+'/manufacturers',wait_until='networkidle')
    pg.set_viewport_size({'width':390,'height':844})
    assert pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    pg.screenshot(path=os.path.join(OUT,'manufacturers-mobile.png'))
    print('PASS  mobile layout')
    assert not errors, errors
    print('PASS  no page errors')
    browser.close()
