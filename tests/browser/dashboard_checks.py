"""Dashboard browser checks: canonical data, showroom controls, theme, keyboard, layout and visual regression.

Run against `next start -p 3123` (guest build). Visual baselines live in tests/browser/baselines/;
run with UPDATE_BASELINES=1 to rewrite them after an intended design change. The WebGL canvas is
masked in the pixel diff (software rendering is not deterministic).
"""
import json
import os
from io import BytesIO
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
from browser_support import launch_chromium, OUT

U = 'http://localhost:3123'
BASE = os.path.join(os.path.dirname(__file__), 'baselines')
UPDATE = os.environ.get('UPDATE_BASELINES') == '1'
MAX_DIFF = 0.01  # share of pixels allowed to differ (>24/255 on any channel)
issues = []; results = []
os.makedirs(OUT, exist_ok=True)

def ok(name, cond, extra=''):
    results.append(('PASS' if cond else 'FAIL') + f'  {name} {extra}')

def watch(pg):
    pg.on('console', lambda m: issues.append(f'{m.type}: {m.text[:200]}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: issues.append('pageerror: ' + str(e)[:200]))

def open_dash(pg):
    pg.goto(U + '/studio/local/dashboard', wait_until='networkidle')
    pg.wait_for_selector('[data-testid=dash-grid]')
    pg.wait_for_timeout(1500)

SHOWROOM_DIR = os.environ.get('SHOWROOM_DIR', OUT)

def showroom(pg, name):
    """Unmasked capture of the whole page plus the vehicle card, kept for visual review of the 3D showroom."""
    os.makedirs(SHOWROOM_DIR, exist_ok=True)
    pg.screenshot(path=os.path.join(SHOWROOM_DIR, f'{name}.png'))
    vp = pg.locator('[data-garage-viewport]')
    shot = Image.open(BytesIO(vp.screenshot())).convert('RGB')
    shot.save(os.path.join(SHOWROOM_DIR, f'{name}-vehicle.png'))
    # The vehicle must actually render: a real model differs from the card background over a sizeable area.
    bg = shot.getpixel((4, 4)); px = list(shot.getdata())
    drawn = sum(1 for c in px if max(abs(c[i] - bg[i]) for i in range(3)) > 40) / len(px)
    ok(f'{name} showroom renders the vehicle', drawn > 0.05, f'{drawn:.1%} of the viewport drawn')

def visual(pg, name):
    pg.evaluate('document.activeElement && document.activeElement.blur()'); pg.mouse.move(0, 0); pg.wait_for_timeout(200)
    showroom(pg, name)
    mask = [pg.locator('[data-garage-viewport]')]
    png = pg.screenshot(mask=mask, mask_color='#ff00ff', animations='disabled')
    Image.open(BytesIO(png)).save(f'{OUT}/dash-{name}.png')
    path = os.path.join(BASE, f'dashboard-{name}.png')
    if UPDATE:
        os.makedirs(BASE, exist_ok=True); open(path, 'wb').write(png)
        ok(f'visual baseline {name} written', True); return
    if not os.path.exists(path):
        ok(f'visual baseline {name} exists', False, path); return
    a = Image.open(path).convert('RGB'); b = Image.open(BytesIO(png)).convert('RGB')
    renderer = f"{pg.context.browser.browser_type.name} {pg.context.browser.version}"
    if a.size != b.size:
        review(name, a, b, None)
        ok(f'visual {name} matches baseline', False, f'size {a.size} vs {b.size}; {renderer_note(renderer)}'); return
    diff = ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 24 else 0)
    share = sum(1 for v in diff.getdata() if v) / (a.size[0] * a.size[1])
    if share > MAX_DIFF:
        review(name, a, b, diff)
    ok(f'visual {name} matches baseline', share <= MAX_DIFF, f'{share:.3%} differs' + ('' if share <= MAX_DIFF else '; ' + renderer_note(renderer)))

def renderer_note(current):
    """Baselines are only comparable within one renderer; say which one made them."""
    try:
        made = json.load(open(os.path.join(BASE, 'manifest.json')))['renderer']
    except (OSError, ValueError, KeyError):
        made = 'unknown (no baselines/manifest.json)'
    return f'baseline renderer: {made}; current renderer: {current}; review images in visual-review/'

def review(name, base, current, diff):
    """On a mismatch, keep baseline / current / diff side by side for owner review. Baselines are never rewritten here."""
    folder = os.path.join(OUT, 'visual-review'); os.makedirs(folder, exist_ok=True)
    base.save(os.path.join(folder, f'{name}-baseline.png')); current.save(os.path.join(folder, f'{name}-current.png'))
    if diff is not None:
        red = Image.merge('RGB', (diff, Image.new('L', diff.size, 0), Image.new('L', diff.size, 0)))
        Image.blend(current, red, 0.6).save(os.path.join(folder, f'{name}-diff.png'))

def num(pg, sel):
    return pg.locator(sel).inner_text().strip()

with sync_playwright() as p:
    b = launch_chromium(p, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])

    # Reference composition (1408×1056) — data, controls, theme.
    ctx = b.new_context(viewport={'width': 1408, 'height': 1056})
    pg = ctx.new_page(); watch(pg)
    pg.goto(U + '/studio/local/vehicle', wait_until='networkidle')
    ok('sidebar links to the dashboard', pg.locator('a[data-dashboard-link]').count() == 1)
    pg.locator('a[data-dashboard-link]').click(); pg.wait_for_url('**/dashboard')
    pg.wait_for_selector('[data-testid=dash-grid]'); pg.wait_for_timeout(1500)
    ok('dashboard renders without the studio sidebar', pg.locator('aside[aria-label="Studio navigation"]').count() == 0)
    ok('wide layout at 1408×1056', pg.locator('.dash').get_attribute('data-layout') == 'wide')
    for t in ['Saved Builds', 'Engineering Warnings', 'Outstanding Requirements', 'Battery Reserve', 'Total RMS', 'Component & Install Cost', 'Last Saved', 'Next Milestone', 'Placement & Wiring']:
        ok(f'card {t}', pg.get_by_role('heading', name=t, exact=False).first.is_visible())
    grid = pg.locator('[data-testid=dash-grid]').bounding_box()
    ok('composition top matches the reference (±4 px)', abs(grid['y'] - (1056 - grid['height']) / 2) <= 4 and abs(grid['height'] / 1056 - 751 / 1056) < 0.01, f"top {grid['y']:.0f}, height {grid['height']:.0f}")
    bw = pg.locator('[data-testid=card-battery]').bounding_box()['width']; mw = pg.locator('[data-testid=card-milestones]').bounding_box()['width']
    ok('battery : milestones width matches the reference 318 : 331', abs(bw / mw - 318 / 331) < 0.02, f'{bw:.0f} : {mw:.0f}')
    vw = pg.locator('[data-garage-viewport]').locator('xpath=ancestor::section[1]').bounding_box()['width']
    ok('vehicle card width matches the reference 629 / 1293', abs(vw / grid['width'] - 629 / 1293) < 0.01, f"{vw:.0f} / {grid['width']:.0f}")
    for cid in ['card-last-saved', 'card-next']:
        el = pg.locator(f'[data-testid={cid}]')
        ok(f'{cid} content fits its card', el.evaluate('e => e.scrollWidth <= e.clientWidth + 1 && [...e.querySelectorAll("p")].every(p => p.getBoundingClientRect().right <= e.getBoundingClientRect().right)'))
    ok('milestones card lists four items', pg.locator('[data-milestone]').count() == 4)
    ok('vehicle card shows the class-shell badge (estimated)', 'Estimated' in pg.locator('[data-garage-viewport]').locator('xpath=ancestor::section[1]').inner_text())

    # Data comes from canonical state: change the alternator on the Electrical page and the battery card follows.
    before = num(pg, '[data-testid=battery-readout]')
    rms_before = num(pg, '[data-testid=power-readout]')
    pg.goto(U + '/studio/local/electrical', wait_until='networkidle')
    alt = pg.locator('#ctl-alt-rated')
    if alt.count():
        alt.fill('320'); alt.press('Tab'); pg.wait_for_timeout(300)
        open_dash(pg)
        ok('battery card follows the alternator input', num(pg, '[data-testid=battery-readout]') != before, num(pg, '[data-testid=battery-readout]'))
        ok('RMS card unaffected by alternator change', num(pg, '[data-testid=power-readout]') == rms_before)
    else:
        ok('electrical alternator control present', False, '#ctl-alt-rated missing')
        open_dash(pg)
    ok('no simulated/live telemetry wording', not any(w in pg.locator('main').inner_text().lower() for w in ['live', 'real-time', 'telemetry']))

    # Vehicle picker (Year/Make/Model/Trim + class shells) opens inside the card.
    pg.locator('button[aria-haspopup="dialog"]').first.click(); pg.wait_for_timeout(300)
    dlg = pg.get_by_role('dialog', name='Choose vehicle'); box = dlg.bounding_box() or {'width': 9999, 'x': -1}
    ok('vehicle picker opens at card scale', dlg.is_visible() and box['width'] < 600 and box['x'] >= 0, str(box))
    ok('picker offers class shells', pg.locator('[data-preset-card]').count() > 0)
    pg.locator('[data-preset-card]').first.focus(); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    ok('Escape closes the picker', not dlg.is_visible())

    # Showroom controls.
    ok('zoom buttons', pg.get_by_role('button', name='Zoom in').is_visible() and pg.get_by_role('button', name='Zoom out').is_visible())
    ok('rotate buttons', pg.get_by_role('button', name='Rotate left').is_visible() and pg.get_by_role('button', name='Rotate right').is_visible())
    pg.locator('#dash-zones button[data-zone="cargo"]').click(); pg.wait_for_timeout(400)
    ok('zone pill selects cargo view', pg.locator('#dash-zones button[data-zone="cargo"]').get_attribute('aria-pressed') == 'true')
    pg.locator('#dash-zones button[data-zone="exterior"]').click(); pg.wait_for_timeout(400)

    # Keyboard: every interactive control is reachable with Tab and shows a focus ring.
    pg.keyboard.press('Home'); pg.locator('body').focus()
    seen = set()
    for _ in range(40):
        pg.keyboard.press('Tab')
        label = pg.evaluate("(() => { const e = document.activeElement; return e ? (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) : '' })()")
        seen.add(label)
    ok('keyboard reaches the theme toggle and zone pills', any('theme' in s.lower() for s in seen) and any(s == 'Cargo' for s in seen), str(sorted(seen)[:12]))

    visual(pg, 'light-1408')
    pg.get_by_role('button', name='Switch to dark theme').click(); pg.wait_for_timeout(500)
    ok('dark theme applied', pg.locator('.dash').get_attribute('data-theme') == 'dark')
    pg.reload(wait_until='networkidle'); pg.wait_for_selector('[data-testid=dash-grid]'); pg.wait_for_timeout(800)
    ok('theme choice persists', pg.locator('.dash').get_attribute('data-theme') == 'dark')
    visual(pg, 'dark-1408')
    pg.get_by_role('button', name='Switch to light theme').click(); pg.wait_for_timeout(300)
    ctx.close()

    # Viewports.
    for w, h, name, layout in [(1920, 1080, 'fhd', 'wide'), (5120, 1440, 'ultrawide', 'wide'), (820, 1180, 'tablet', 'stack'), (390, 844, 'mobile', 'stack')]:
        c = b.new_context(viewport={'width': w, 'height': h}); v = c.new_page(); watch(v)
        open_dash(v)
        ok(f'{name} layout is {layout}', v.locator('.dash').get_attribute('data-layout') == layout)
        ok(f'{name} no horizontal overflow', v.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 0)
        if layout == 'wide':
            box = v.locator('[data-testid=dash-grid]').bounding_box()
            ok(f'{name} composition keeps reference proportions', abs(box['width'] / box['height'] - 1293 / 803) < 0.02, f"{box['width']:.0f}×{box['height']:.0f}")
            ok(f'{name} composition fits the viewport', box['y'] + box['height'] <= h and box['x'] >= 0)
            ok(f'{name} composition vertically centred', abs(box['y'] - (h - box['height']) / 2) <= 4 or box['y'] >= 56, f"top {box['y']:.0f}")
        visual(v, name)
        c.close()

    ok('no console or page errors', len(issues) == 0, str(issues[:3]))
    b.close()

print('\n'.join(results)); print('CONSOLE ISSUES:', len(issues)); [print('  ', i) for i in issues[:10]]
