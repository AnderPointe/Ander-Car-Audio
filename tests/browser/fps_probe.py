"""Frame-rate probe for the WebGL views (dashboard showroom and 3D Garage).

Run on REAL hardware with a GPU. Software rendering in CI or a sandbox is not an acceptance result.

    npx next build && npx next start -p 3123
    python3 tests/browser/fps_probe.py                  # headed Chrome with the GPU
    BASE_URL=https://<staging-host> python3 tests/browser/fps_probe.py

Targets (AGENTS.md): >= 60 FPS desktop, >= 30 FPS on the mobile reference.
The mobile case emulates a 390x844 phone with 4x CPU throttling. A real phone is still
the reference; record it separately.
"""
import json, os, sys
from playwright.sync_api import sync_playwright

U = os.environ.get('BASE_URL', 'http://localhost:3123')
SECONDS = float(os.environ.get('FPS_SECONDS', '6'))
HEADLESS = os.environ.get('HEADLESS') == '1'

MEASURE = """async (secs) => {
  // Orbit the camera with synthetic drags so the scene really re-renders every frame.
  const c = document.querySelector('[data-garage-viewport] canvas, canvas');
  const r = c.getBoundingClientRect();
  const at = (x) => ({ clientX: r.left + r.width * x, clientY: r.top + r.height * 0.5, bubbles: true, pointerId: 1, button: 0, buttons: 1 });
  c.dispatchEvent(new PointerEvent('pointerdown', at(0.3)));
  const times = []; const t0 = performance.now(); let x = 0.3;
  await new Promise((done) => {
    const tick = (t) => {
      times.push(t); x = 0.3 + 0.4 * Math.abs(Math.sin((t - t0) / 900));
      c.dispatchEvent(new PointerEvent('pointermove', at(x)));
      if (t - t0 < secs * 1000) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  });
  c.dispatchEvent(new PointerEvent('pointerup', at(x)));
  const d = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
  const avg = d.reduce((a, b) => a + b, 0) / d.length;
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return { fps: 1000 / avg, p95ms: d[Math.floor(d.length * 0.95)], frames: d.length,
           renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown' };
}"""

CASES = [
    ('desktop dashboard', '/studio/local/dashboard', {'width': 1920, 'height': 1080}, 1, 60),
    ('desktop 3D garage', '/studio/local/garage', {'width': 1920, 'height': 1080}, 1, 60),
    ('mobile dashboard', '/studio/local/dashboard', {'width': 390, 'height': 844}, 4, 30),
    ('mobile 3D garage', '/studio/local/garage', {'width': 390, 'height': 844}, 4, 30),
]

out = []
with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get('CHROME_CHANNEL', 'chrome'), headless=HEADLESS, args=['--ignore-gpu-blocklist', '--enable-gpu-rasterization'])
    for name, path, vp, throttle, target in CASES:
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if vp['width'] < 500 else 1)
        pg = ctx.new_page()
        if throttle > 1:
            ctx.new_cdp_session(pg).send('Emulation.setCPUThrottlingRate', {'rate': throttle})
        pg.goto(U + path, wait_until='networkidle'); pg.wait_for_selector('canvas', timeout=30000); pg.wait_for_timeout(2500)
        r = pg.evaluate(MEASURE, SECONDS)
        r.update(case=name, target=target, passed=r['fps'] >= target * 0.95)
        out.append(r); ctx.close()
        print(f"{'PASS' if r['passed'] else 'FAIL'}  {name}: {r['fps']:.1f} FPS (target {target}), p95 {r['p95ms']:.1f} ms, {r['renderer']}")
    b.close()

if any('SwiftShader' in r['renderer'] or 'llvmpipe' in r['renderer'] for r in out):
    print('NOTE: software renderer detected. These numbers are not a hardware acceptance result.')
json.dump(out, open(os.environ.get('FPS_OUT', 'fps-results.json'), 'w'), indent=2)
sys.exit(0 if all(r['passed'] for r in out) else 1)
