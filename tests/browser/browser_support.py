"""Shared Chromium launch settings for the existing Python Playwright suites."""
import os

OUT = os.environ.get("BROWSER_ARTIFACT_DIR", "/tmp/shots")
os.makedirs(OUT, exist_ok=True)

def launch_chromium(playwright, args=()):
    # Keep the explicitly disabled-WebGL fallback test distinct from software rendering.
    if "--disable-webgl" in args:
        flags = list(args)
    else:
        flags = [arg for arg in args if not arg.startswith(("--use-gl=", "--use-angle="))]
        flags += ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl",
                  "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    # Local runs may point at a system Chrome; CI always uses Playwright's pinned Chromium.
    exe = os.environ.get("BROWSER_EXECUTABLE") or None
    return playwright.chromium.launch(args=list(dict.fromkeys(flags)), executable_path=exe)


# --- Deterministic visual environment -------------------------------------------------------
# Pixel baselines depend on everything below; record changes in baselines/manifest.json.
VISUAL_ENV = dict(device_scale_factor=1, locale="en-US", timezone_id="America/Chicago", color_scheme="light")
# Fixed wall clock for Date/new Date only (rendering timers keep running). Baselines show "Dec 7, 2026".
FIXED_TIME = "2026-12-07T18:00:00Z"


def visual_context(browser, **kwargs):
    """A browser context with fixed locale, time zone, scale and wall-clock time for screenshot tests."""
    ctx = browser.new_context(**{**VISUAL_ENV, **kwargs})
    ctx.clock.set_fixed_time(FIXED_TIME)
    return ctx


# --- Narrowly scoped expected HTTP errors ------------------------------------------------------
class ExpectedErrors:
    """Allow a console error only for an exact URL that a test deliberately requested and whose
    response status was confirmed. Each allowance is consumed once; anything else is reported."""

    def __init__(self):
        self.allowed = {}     # url -> expected status
        self.seen = []        # (url, status) responses observed for allowed URLs
        self.issues = []

    def expect(self, url, status):
        self.allowed[url] = status

    def on_response(self, response):
        if self.allowed.get(response.url) == response.status:
            self.seen.append((response.url, response.status))

    def is_expected(self, msg):
        loc = (getattr(msg, "location", None) or {}).get("url", "")
        status = self.allowed.get(loc)
        if status is None or (loc, status) not in self.seen:
            return False
        if not msg.text.startswith(f"Failed to load resource: the server responded with a status of {status} "):
            return False
        self.seen.remove((loc, status))   # one allowance per confirmed response
        return True

    def attach(self, page, record):
        """Wire to a page; `record(text)` receives every unexpected console error."""
        page.on("response", self.on_response)
        page.on("console", lambda m: record(f"{m.type}: {m.text[:160]}")
                if m.type == "error" and not self.is_expected(m) else None)
