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
