"""Auth / cloud browser checks (signed-out). Run against `next start -p 3123` built WITH public Supabase env.

Signed-in flows need a real inbox for the magic link; they are covered by
supabase/tests/cloud_rls_test.sql (database) and src/cloud unit tests.
Requests to the Supabase host are allowed to fail here (sandbox egress).
"""
import re
from playwright.sync_api import sync_playwright
from browser_support import launch_chromium, OUT

U = 'http://localhost:3123'
UUID = '3f2c4a1e-8b7d-4c6e-9a0b-1c2d3e4f5a6b'
results = []; page_errors = []

def ok(name, cond, extra=''):
    results.append(('PASS' if cond else 'FAIL') + f'  {name} {extra}')

with sync_playwright() as p:
    b = launch_chromium(p, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 950})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: page_errors.append(str(e)[:200]))

    pg.goto(U + '/builds')
    ok('signed-out /builds → login with next', re.search(r'/login\?next=%2Fbuilds$', pg.url) is not None, pg.url)
    pg.goto(U + f'/studio/{UUID}/garage')
    ok('signed-out cloud build → login with next', '/login?next=' in pg.url and UUID in pg.url, pg.url)
    r = pg.goto(U + '/studio/not-a-uuid/vehicle')
    ok('non-UUID, non-local build id → 404', r.status == 404, str(r.status))

    pg.goto(U + '/studio/local/vehicle', wait_until='networkidle')
    ok('guest build still open without an account', pg.url.endswith('/studio/local/vehicle') and pg.get_by_role('heading', name='Vehicle & Fitment').is_visible())
    ok('sidebar offers sign-in for cloud save', pg.get_by_role('link', name='Sign in to save builds to the cloud').is_visible())
    lookup = pg.get_by_role('region', name='Find your vehicle') if pg.get_by_role('region', name='Find your vehicle').count() else pg.locator('section[aria-label="Find your vehicle"]')
    ok('Year/Make/Model/Trim selector rendered', lookup.count() == 1 and pg.locator('#ctl-vehicle-year').count() == 1 and pg.locator('#ctl-vehicle-trim').count() == 1)
    pg.wait_for_timeout(1500)
    ok('selector degrades cleanly when the vehicle API is unreachable', pg.locator('#ctl-vehicle-make').is_disabled() and len(page_errors) == 0, str(page_errors[:2]))
    ok('no Supabase auth cookies for anonymous visitors', not any(c['name'].startswith('sb-') and 'auth-token' in c['name'] for c in ctx.cookies()))

    pg.goto(U + '/login?next=//evil.example', wait_until='networkidle')
    ok('login page renders the email-link form', pg.get_by_role('button', name='Email me a sign-in link').is_visible())
    pg.fill('#login-email', 'not-an-email'); pg.get_by_role('button', name='Email me a sign-in link').click()
    ok('invalid email rejected client-side', pg.get_by_role('alert').filter(has_text='valid email').is_visible())
    ok('guest escape hatch on login page', pg.get_by_role('link', name='continue with the browser-only build').is_visible())

    pg.goto(U + '/auth/confirm?next=https://evil.example')
    ok('confirm without a code → login error, never off-site', pg.url.startswith(U + '/login?error=link_invalid'), pg.url)
    ok('invalid-link message shown', pg.get_by_text('invalid or has expired').is_visible())
    r = pg.request.get(U + '/auth/signout', max_redirects=0)
    ok('sign-out refuses GET (POST only)', r.status == 405, str(r.status))

    html = pg.goto(U + '/studio/local/vehicle').text()
    ok('no service-role or secret key in the page', 'service_role' not in html and 'sb_secret_' not in html)
    b.close()

print('\n'.join(results)); print('PAGE ERRORS:', len(page_errors)); [print('  ', e) for e in page_errors[:5]]
